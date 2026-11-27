use std::path::Path;

use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

const DEFAULT_EXPORT_FILE_NAME: &str = "zoku-anime-list.xml";
const MAX_EXPORT_XML_BYTES: usize = 32 * 1024 * 1024;

pub(crate) fn sanitize_default_file_name(input: &str) -> String {
    let base = Path::new(input.trim())
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("")
        .trim();

    let mut cleaned: String = base
        .chars()
        .filter(|ch| !ch.is_control() && !matches!(ch, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    cleaned = cleaned.trim_matches(|ch: char| ch == '.' || ch.is_whitespace()).to_string();

    if cleaned.is_empty() {
        return DEFAULT_EXPORT_FILE_NAME.to_string();
    }

    if cleaned.to_ascii_lowercase().ends_with(".xml") {
        cleaned
    } else {
        format!("{cleaned}.xml")
    }
}

pub(crate) fn validate_xml_payload(xml: &str) -> Result<(), String> {
    if xml.is_empty() {
        return Err("El contenido XML está vacío.".to_string());
    }
    if xml.len() > MAX_EXPORT_XML_BYTES {
        return Err("El archivo XML supera el tamaño máximo permitido.".to_string());
    }
    let trimmed = xml.trim_start();
    if !trimmed.starts_with("<?xml") && !trimmed.starts_with("<myanimelist") {
        return Err("El contenido generado no tiene encabezado XML válido.".to_string());
    }
    Ok(())
}

pub(crate) fn write_xml_file(path: &Path, xml: &str) -> Result<String, String> {
    validate_xml_payload(xml)?;
    let target = if path.extension().is_none() {
        path.with_extension("xml")
    } else {
        path.to_path_buf()
    };
    crate::atomic_file::atomic_write(&target, xml.as_bytes())?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command]
pub(crate) async fn export_mal_xml(
    app: AppHandle,
    default_file_name: String,
    xml_content: String,
) -> Result<Option<String>, String> {
    validate_xml_payload(&xml_content)?;
    let safe_name = sanitize_default_file_name(&default_file_name);

    let (tx, rx) = tokio::sync::oneshot::channel();
    let mut builder = app
        .dialog()
        .file()
        .set_file_name(&safe_name)
        .add_filter("XML", &["xml"]);

    if let Some(window) = app.get_webview_window("main") {
        builder = builder.set_parent(&window);
    }

    builder.save_file(move |selected| {
        let _ = tx.send(selected);
    });

    let selected = rx.await.map_err(|error| error.to_string())?;
    let Some(file_path) = selected else {
        return Ok(None);
    };

    let target_path = file_path.into_path().map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || write_xml_file(&target_path, &xml_content))
        .await
        .map_err(|error| error.to_string())?
        .map(Some)
}

#[cfg(test)]
mod tests {
    use super::{sanitize_default_file_name, validate_xml_payload, write_xml_file};
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn sanitizes_default_file_names() {
        assert_eq!(sanitize_default_file_name("../../evil:name?.xml"), "evilname.xml");
        assert_eq!(sanitize_default_file_name("   "), "zoku-anime-list.xml");
        assert_eq!(sanitize_default_file_name("zoku-list"), "zoku-list.xml");
        assert_eq!(
            sanitize_default_file_name("zoku-anime-list-2026-11-26.xml"),
            "zoku-anime-list-2026-11-26.xml"
        );
    }

    #[test]
    fn validates_xml_payload_bounds_and_prefix() {
        assert!(validate_xml_payload("").is_err());
        assert!(validate_xml_payload("{}").is_err());
        assert!(validate_xml_payload("<?xml version=\"1.0\"?><myanimelist/>").is_ok());
        assert!(validate_xml_payload("<myanimelist></myanimelist>").is_ok());
    }

    #[test]
    fn writes_xml_atomically_with_extension_fallback() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp_dir = std::env::temp_dir().join(format!("zoku_xml_export_{stamp}"));
        fs::create_dir_all(&temp_dir).unwrap();

        let target = temp_dir.join("backup");
        let xml = "<?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n<myanimelist></myanimelist>\n";
        let saved = write_xml_file(&target, xml).unwrap();
        let expected_path = temp_dir.join("backup.xml");
        assert_eq!(saved, expected_path.to_string_lossy());
        assert_eq!(fs::read_to_string(&expected_path).unwrap(), xml);

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
