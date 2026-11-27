use std::{
    collections::VecDeque,
    sync::{Arc, OnceLock},
    time::Duration,
};

use regex::Regex;
use serde_json::Value;

use super::{now_ms, process, trace, Sample, SessionEnd, Worker};

const MAX_BODY_BYTES: usize = 128 * 1024;

pub(super) fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(1))
        .build()
        .map_err(|_| "local HTTP client unavailable".into())
}

pub(super) async fn fetch_body(client: &reqwest::Client, url: &str) -> Result<String, String> {
    tokio::time::timeout(Duration::from_secs(1), async {
        let mut response = client
            .get(url)
            .send()
            .await
            .map_err(|_| "HTTP request failed")?;
        if !response.status().is_success() {
            return Err(format!("HTTP {}", response.status().as_u16()));
        }
        if response
            .content_length()
            .map(|size| size > MAX_BODY_BYTES as u64)
            .unwrap_or(false)
        {
            return Err("HTTP body too large".into());
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| "HTTP body failed")? {
            if bytes.len() + chunk.len() > MAX_BODY_BYTES {
                return Err("HTTP body too large".into());
            }
            bytes.extend_from_slice(&chunk);
        }
        String::from_utf8(bytes).map_err(|_| "HTTP body is not UTF-8".into())
    })
    .await
    .map_err(|_| "HTTP deadline exceeded".to_string())?
}

fn numeric(value: Option<&Value>) -> Option<f64> {
    value
        .and_then(|value| value.as_f64().or_else(|| value.as_str()?.parse().ok()))
        .filter(|value| value.is_finite() && *value >= 0.0)
}

fn state(value: Option<i64>) -> String {
    match value {
        Some(0) => "Stopped",
        Some(1) => "Paused",
        Some(2) => "Playing",
        _ => "Unknown",
    }
    .into()
}

pub(super) fn parse_json(body: &str, at: u64) -> Option<Sample> {
    let value: Value = serde_json::from_str(body).ok()?;
    if !value.is_object() || value.get("path").is_none() {
        return None;
    }
    Some(Sample {
        filepath: value
            .get("path")
            .and_then(Value::as_str)
            .filter(|path| !path.is_empty())
            .map(str::to_owned),
        state: state(value.get("state").and_then(Value::as_i64)),
        position: numeric(value.get("position")),
        duration: numeric(value.get("duration")).filter(|value| *value > 0.0),
        rate: numeric(value.get("rate")).filter(|value| *value > 0.0),
        estimated_rate: false,
        at,
    })
}

fn html_value(body: &str, field: &str) -> Option<String> {
    static ELEMENT: OnceLock<Regex> = OnceLock::new();
    static ID: OnceLock<Regex> = OnceLock::new();
    let element = ELEMENT.get_or_init(|| {
        Regex::new(r"(?is)<([a-z][a-z0-9]*)\b([^>]*)>(.*?)</[a-z][a-z0-9]*\s*>").unwrap()
    });
    let id = ID
        .get_or_init(|| Regex::new(r#"(?i)\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))"#).unwrap());
    // Busca etiquetas de apertura por separado para que html/body externos no oculten campos internos.
    static OPEN: OnceLock<Regex> = OnceLock::new();
    let open = OPEN.get_or_init(|| Regex::new(r"(?is)<([a-z][a-z0-9]*)\b([^>]*)>").unwrap());
    let mut found = None;
    for tag in open.captures_iter(body) {
        let Some(id_value) = id.captures(&tag[2]) else {
            continue;
        };
        let name = id_value
            .get(1)
            .or_else(|| id_value.get(2))
            .or_else(|| id_value.get(3))?
            .as_str();
        if !name.eq_ignore_ascii_case(field) {
            continue;
        }
        let offset = tag.get(0)?.start();
        let full = element.captures(&body[offset..])?;
        if full.get(0)?.start() != 0 {
            return None;
        }
        let value = full[3].trim().to_string();
        if found.as_ref().map(|old| old != &value).unwrap_or(false) {
            return None;
        }
        found = Some(value);
    }
    found
}

fn decode_entities(text: &str) -> String {
    static ENTITY: OnceLock<Regex> = OnceLock::new();
    ENTITY
        .get_or_init(|| Regex::new(r"&(#x[0-9a-fA-F]+|#[0-9]+|amp|quot|apos|lt|gt|nbsp);").unwrap())
        .replace_all(text, |capture: &regex::Captures<'_>| match &capture[1] {
            "amp" => "&".into(),
            "quot" => "\"".into(),
            "apos" => "'".into(),
            "lt" => "<".into(),
            "gt" => ">".into(),
            "nbsp" => "\u{a0}".into(),
            value => {
                let number = if let Some(hex) = value.strip_prefix("#x") {
                    u32::from_str_radix(hex, 16).ok()
                } else {
                    value.strip_prefix('#').and_then(|value| value.parse().ok())
                };
                number
                    .and_then(char::from_u32)
                    .map(|value| value.to_string())
                    .unwrap_or_else(|| capture[0].to_string())
            }
        })
        .into_owned()
}

pub(super) fn parse_html(body: &str, be: bool, at: u64) -> Option<Sample> {
    let path = html_value(body, "filepath")?;
    let number = |field| {
        html_value(body, field)
            .and_then(|value| value.parse::<f64>().ok())
            .filter(|value| value.is_finite() && *value >= 0.0)
    };
    Some(Sample {
        filepath: (!path.is_empty()).then(|| if be { path } else { decode_entities(&path) }),
        state: state(html_value(body, "state").and_then(|value| value.parse().ok())),
        position: number("position"),
        duration: number("duration").filter(|value| *value > 0.0),
        // El servidor web de MPC-BE fija este campo en 1 sin reflejar la velocidad real.
        rate: if be {
            None
        } else {
            number("playbackrate").filter(|value| *value > 0.0)
        },
        estimated_rate: false,
        at,
    })
}

#[derive(Default)]
pub(super) struct RateEstimator {
    samples: VecDeque<(u64, f64)>,
    revision: Option<u64>,
}

impl RateEstimator {
    pub fn reset(&mut self) {
        self.samples.clear();
        self.revision = None;
    }

    pub fn sample_in_revision(
        &mut self,
        revision: u64,
        state: &str,
        position: Option<f64>,
        at: u64,
    ) -> Option<f64> {
        if self.revision != Some(revision) {
            self.reset();
            self.revision = Some(revision);
        }
        self.sample(state, position, at)
    }

    pub fn sample(&mut self, state: &str, position: Option<f64>, at: u64) -> Option<f64> {
        let Some(position) = position.filter(|position| position.is_finite() && *position >= 0.0)
        else {
            self.reset();
            return None;
        };
        if state != "Playing" {
            self.reset();
            return None;
        }
        if let Some((previous_at, previous_position)) = self.samples.back() {
            let elapsed = at.saturating_sub(*previous_at) as f64;
            let speed = (position - previous_position) / elapsed;
            if !(500.0..=2500.0).contains(&elapsed) || !(0.25..=4.0).contains(&speed) {
                self.reset();
            }
        }
        self.samples.push_back((at, position));
        while self.samples.len() > 4 {
            self.samples.pop_front();
        }
        if self.samples.len() < 4 {
            return None;
        }
        let samples = self.samples.make_contiguous();
        let mut speeds = samples
            .windows(2)
            .map(|window| (window[1].1 - window[0].1) / (window[1].0 - window[0].0) as f64)
            .collect::<Vec<_>>();
        speeds.sort_by(f64::total_cmp);
        let median = speeds[1];
        if speeds[2] - speeds[0] > median * 0.15 {
            self.reset();
            self.samples.push_back((at, position));
            return None;
        }
        Some(median)
    }
}

#[derive(Default)]
pub(super) struct FileFence {
    confirmed: Option<String>,
    pending: Option<(String, f64)>,
    initial: bool,
}

fn path_key(path: &str) -> String {
    #[cfg(windows)]
    {
        path.replace('/', "\\")
            .to_lowercase()
            .trim_start_matches(r"\\?\")
            .to_string()
    }
    #[cfg(not(windows))]
    {
        path.to_string()
    }
}

impl FileFence {
    pub fn confirm(&mut self, sample: &Sample, expected: &str) -> bool {
        if !sample.coherent() {
            self.pending = None;
            return false;
        }
        let path = path_key(sample.filepath.as_deref().unwrap_or_default());
        let duration = sample.duration.unwrap_or_default();
        if self.confirmed.as_ref() == Some(&path) {
            self.pending = None;
            return true;
        }
        let first_expected = !self.initial && path == path_key(expected);
        self.initial = true;
        let repeated = self
            .pending
            .as_ref()
            .map(|(old, old_duration)| {
                old == &path && (duration - old_duration).abs() <= (duration * 0.01).max(1000.0)
            })
            .unwrap_or(false);
        if first_expected || repeated {
            self.confirmed = Some(path);
            self.pending = None;
            true
        } else {
            self.confirmed = None;
            self.pending = Some((path, duration));
            false
        }
    }
}

#[derive(Clone, Copy)]
pub(super) enum Endpoint {
    Negotiate,
    Json,
    Html,
}

fn ambiguous(at: u64) -> Sample {
    Sample {
        filepath: None,
        state: "Unknown".into(),
        position: None,
        duration: None,
        rate: None,
        estimated_rate: false,
        at,
    }
}

pub(super) async fn poll(
    client: &reqwest::Client,
    base: &str,
    endpoint: &mut Endpoint,
    be: bool,
) -> Result<Sample, String> {
    let start = now_ms();
    if !matches!(endpoint, Endpoint::Html) {
        let result = fetch_body(client, &format!("{base}/status.json")).await;
        let at = start + now_ms().saturating_sub(start) / 2;
        if let Ok(body) = &result {
            if let Some(sample) = parse_json(body, at) {
                *endpoint = Endpoint::Json;
                return Ok(sample);
            }
        }
        if matches!(endpoint, Endpoint::Json) {
            return result.map(|_| ambiguous(at));
        }
        *endpoint = Endpoint::Html;
    }
    let start = now_ms();
    let body = fetch_body(client, &format!("{base}/variables.html")).await?;
    let at = start + now_ms().saturating_sub(start) / 2;
    Ok(parse_html(&body, be, at).unwrap_or_else(|| ambiguous(at)))
}

pub(super) async fn session(worker: &mut Worker) -> SessionEnd {
    let port = worker.config.borrow().port;
    let Some(port) = port else {
        return SessionEnd::Retry { healthy: false };
    };
    let owner = match process::endpoint_owner(port) {
        Ok(pid) => pid,
        Err(error) => {
            trace(&error, 0, 0);
            return SessionEnd::Retry { healthy: false };
        }
    };
    let identity = match process::ProcessIdentity::open(owner, &worker.descriptor.executable) {
        Ok(identity) => Arc::new(identity),
        Err(error) => {
            trace(&error, 0, 0);
            return SessionEnd::Retry { healthy: false };
        }
    };
    if let Err(error) = worker.binding_requirement(&identity) {
        trace(&error, 0, 0);
        return SessionEnd::Retry { healthy: false };
    }
    let client = match client() {
        Ok(client) => client,
        Err(_) => return SessionEnd::Retry { healthy: false },
    };
    let base = format!("http://127.0.0.1:{port}");
    let mut endpoint = if worker.descriptor.mpc_be {
        Endpoint::Html
    } else {
        Endpoint::Negotiate
    };
    let mut fence = FileFence::default();
    let mut estimator = RateEstimator::default();
    let mut path = None;
    let expected = worker
        .descriptor
        .expected_path
        .to_string_lossy()
        .into_owned();
    let be = worker.descriptor.mpc_be;
    let mut count = 0u64;
    let mut interval = tokio::time::interval(Duration::from_secs(1));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    loop {
        if worker.stopped() {
            return SessionEnd::Stop;
        }
        if identity.running() == Some(false) {
            return SessionEnd::Retry { healthy: count > 0 };
        }
        tokio::select! {
            _ = worker.cancel.changed() => return SessionEnd::Stop,
            changed = worker.config.changed() => {
                if changed.is_err() { return SessionEnd::Stop; }
                if worker.config.borrow_and_update().port != Some(port) { return SessionEnd::Retry { healthy: count > 0 }; }
                continue;
            },
            _ = interval.tick() => {}
        }
        // Nunca aceptar un endpoint cuyo proceso propietario haya sido reemplazado.
        if process::endpoint_owner(port).ok() != Some(owner) {
            return SessionEnd::Retry { healthy: count > 0 };
        }
        let began = now_ms();
        let result = tokio::select! {
            _ = worker.cancel.changed() => return SessionEnd::Stop,
            result = poll(&client, &base, &mut endpoint, be) => result,
        };
        if worker.stopped() {
            return SessionEnd::Stop;
        }
        // Puede llegar una actualización mientras la petición HTTP sigue en curso.
        if worker.config.borrow().port != Some(port) {
            return SessionEnd::Retry { healthy: count > 0 };
        }
        let mut sample = match result {
            Ok(sample) => sample,
            Err(error) => {
                trace(
                    &format!(
                        "mpc request={count} rtt={} error={error}",
                        now_ms().saturating_sub(began)
                    ),
                    0,
                    0,
                );
                return SessionEnd::Retry { healthy: count > 0 };
            }
        };
        if count == 0 {
            if let Err(error) = worker.bind(identity.clone(), worker.expected_sample(&sample)) {
                trace(&error, 0, 0);
                return SessionEnd::Retry { healthy: false };
            }
            worker.revision();
            worker.connection(true, false);
        }
        count += 1;
        trace(
            &format!("mpc request={count} rtt={}", now_ms().saturating_sub(began)),
            0,
            0,
        );
        if path != sample.filepath {
            estimator.reset();
            path = sample.filepath.clone();
        }
        let confirmed = fence.confirm(&sample, &expected);
        let revision = worker
            .shared
            .lock()
            .map(|shared| shared.observation.revision)
            .unwrap_or(0);
        if be {
            sample.rate = if confirmed {
                estimator.sample_in_revision(revision, &sample.state, sample.position, sample.at)
            } else {
                estimator.reset();
                None
            };
            sample.estimated_rate = sample.rate.is_some();
        }
        worker.accept_sample(sample, confirmed);
        if worker
            .shared
            .lock()
            .map(|shared| shared.observation.revision != revision)
            .unwrap_or(true)
        {
            estimator.reset();
        }
    }
}
