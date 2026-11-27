use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    AppHandle, Runtime,
};

pub fn tray_labels(lang: &str) -> (&'static str, &'static str, &'static str) {
    if lang.eq_ignore_ascii_case("en") {
        ("Open Zoku", "Open anime folder", "Quit")
    } else {
        ("Abrir Zoku", "Abrir carpeta de animes", "Salir")
    }
}

pub fn build_tray_menu<R: Runtime>(app: &AppHandle<R>, lang: &str) -> tauri::Result<Menu<R>> {
    let menu = Menu::new(app)?;
    let (open_label, open_folder_label, quit_label) = tray_labels(lang);

    let open_item = MenuItem::with_id(app, "tray_open", open_label, true, None::<&str>)?;
    menu.append(&open_item)?;

    let open_folder_item = MenuItem::with_id(
        app,
        "tray_open_folder",
        open_folder_label,
        true,
        None::<&str>,
    )?;
    menu.append(&open_folder_item)?;

    let sep = PredefinedMenuItem::separator(app)?;
    menu.append(&sep)?;

    let quit_item = MenuItem::with_id(app, "tray_quit", quit_label, true, None::<&str>)?;
    menu.append(&quit_item)?;

    Ok(menu)
}

#[cfg(test)]
mod tests {
    use super::tray_labels;

    #[test]
    fn returns_localized_tray_labels() {
        assert_eq!(
            tray_labels("es"),
            ("Abrir Zoku", "Abrir carpeta de animes", "Salir")
        );
        assert_eq!(
            tray_labels("en"),
            ("Open Zoku", "Open anime folder", "Quit")
        );
        assert_eq!(
            tray_labels("EN"),
            ("Open Zoku", "Open anime folder", "Quit")
        );
        assert_eq!(
            tray_labels("unknown"),
            ("Abrir Zoku", "Abrir carpeta de animes", "Salir")
        );
    }
}
