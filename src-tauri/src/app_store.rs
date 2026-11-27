use crate::atomic_file::atomic_write;
use std::{
    fs, io,
    path::Path,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};

use serde_json::{Map, Value};
use tauri::{AppHandle, Manager, Runtime};

const STORE_FILE: &str = "zoku-data.json";
const DRAFT_FILE: &str = "rating-drafts.json";

#[derive(Default)]
pub(crate) struct AppStoreState {
    document: Mutex<Option<Map<String, Value>>>,
    drafts: Mutex<()>,
    exit_on_close: AtomicBool,
}

fn read_object(path: &Path) -> Result<Map<String, Value>, String> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice::<Map<String, Value>>(&bytes)
            .map_err(|error| format!("No se pudo leer {}: {error}", path.display())),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Map::new()),
        Err(error) => Err(format!("No se pudo leer {}: {error}", path.display())),
    }
}

fn validate_main(document: &Map<String, Value>) -> Result<(), String> {
    for key in ["myAnimes", "localFiles", "settings"] {
        if document.get(key).is_some_and(|value| !value.is_object()) {
            return Err(format!(
                "Campo inválido: {key}. El archivo se conserva sin modificar."
            ));
        }
    }
    if document
        .get("inboxItems")
        .is_some_and(|value| !value.is_array())
    {
        return Err("Bandeja inválida".into());
    }
    if document
        .get("folderPath")
        .is_some_and(|value| !value.is_string())
    {
        return Err("Ruta de biblioteca inválida".into());
    }
    Ok(())
}

pub(crate) fn load_store<R: Runtime>(app: &AppHandle<R>) -> Result<Map<String, Value>, String> {
    let state = app.state::<AppStoreState>();
    let mut current = state
        .document
        .lock()
        .map_err(|_| "Store lock unavailable")?;
    if let Some(document) = current.as_ref() {
        return Ok(document.clone());
    }
    let document = read_object(
        &app.path()
            .app_data_dir()
            .map_err(|error| error.to_string())?
            .join(STORE_FILE),
    )?;
    validate_main(&document)?;
    state.exit_on_close.store(
        crate::settings_exit::exits_on_close(document.get("settings")),
        Ordering::Release,
    );
    *current = Some(document.clone());
    Ok(document)
}

pub(crate) fn exit_on_close<R: Runtime>(app: &AppHandle<R>) -> bool {
    // Los eventos de ventana no deben esperar escrituras JSON en el hilo de UI.
    app.state::<AppStoreState>()
        .exit_on_close
        .load(Ordering::Acquire)
}

pub(crate) fn ui_language<R: Runtime>(app: &AppHandle<R>) -> String {
    let state = app.state::<AppStoreState>();
    let Ok(guard) = state.document.lock() else {
        return "es".to_string();
    };
    let Some(doc) = guard.as_ref() else {
        return "es".to_string();
    };
    match doc
        .get("settings")
        .and_then(|s| s.get("uiLanguage"))
        .and_then(Value::as_str)
    {
        Some("en") => "en".to_string(),
        _ => "es".to_string(),
    }
}

#[tauri::command]
pub(crate) async fn persist_app_store(
    app: AppHandle,
    document: Map<String, Value>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppStoreState>();
        let mut current = state
            .document
            .lock()
            .map_err(|_| "Store lock unavailable")?;
        if current.is_none() {
            return Err("El store no se pudo cargar; no se sobrescribirán sus datos".into());
        }
        validate_main(&document)?;
        let bytes = serde_json::to_vec(&document).map_err(|error| error.to_string())?;
        atomic_write(
            &app.path()
                .app_data_dir()
                .map_err(|error| error.to_string())?
                .join(STORE_FILE),
            &bytes,
        )?;
        let exit_on_close = crate::settings_exit::exits_on_close(document.get("settings"));
        *current = Some(document);
        state.exit_on_close.store(exit_on_close, Ordering::Release);
        Ok(())
    })
    .await
    .map_err(|error| error.to_string())?
}

fn validate_drafts(document: &Map<String, Value>) -> Result<(), String> {
    if document.get("version").and_then(Value::as_u64) != Some(1)
        || !document.get("records").is_some_and(Value::is_array)
        || document
            .get("retiredRecords")
            .is_some_and(|records| !records.is_array())
    {
        return Err(
            "Formato de borradores desconocido. El archivo se conserva sin modificar.".into(),
        );
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn load_rating_drafts(app: AppHandle) -> Result<Map<String, Value>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppStoreState>();
        let _lock = state.drafts.lock().map_err(|_| "Draft lock unavailable")?;
        let path = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?
            .join(DRAFT_FILE);
        let document = match fs::read(&path) {
            Ok(bytes) => serde_json::from_slice::<Map<String, Value>>(&bytes)
                .map_err(|error| error.to_string())?,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                serde_json::from_value(serde_json::json!({"version": 1, "records": []}))
                    .map_err(|error| error.to_string())?
            }
            Err(error) => return Err(error.to_string()),
        };
        validate_drafts(&document)?;
        Ok(document)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn persist_rating_drafts(
    app: AppHandle,
    document: Map<String, Value>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        validate_drafts(&document)?;
        let state = app.state::<AppStoreState>();
        let _lock = state.drafts.lock().map_err(|_| "Draft lock unavailable")?;
        let path = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?
            .join(DRAFT_FILE);
        // No convertir un documento ilegible o de una versión futura en uno vacío.
        match fs::read(&path) {
            Ok(bytes) => validate_drafts(
                &serde_json::from_slice(&bytes).map_err(|error| error.to_string())?,
            )?,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.to_string()),
        }
        let bytes = serde_json::to_vec(&document).map_err(|error| error.to_string())?;
        if bytes.len() > 16 * 1024 * 1024 {
            return Err("Los borradores superan el tamaño permitido".into());
        }
        atomic_write(&path, &bytes)
    })
    .await
    .map_err(|error| error.to_string())?
}

// Mantiene la firma para el contrato de validación del store en pruebas.
#[cfg(test)]
pub(crate) fn validate_store_bytes(bytes: &[u8]) -> Result<(), String> {
    serde_json::from_slice::<std::collections::HashMap<String, Value>>(bytes)
        .map(|_| ())
        .map_err(|error| error.to_string())
}
