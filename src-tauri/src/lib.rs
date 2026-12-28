#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[tauri::command]
fn desktop_install_kind() -> &'static str {
    if std::env::var_os("FLATPAK_ID").is_some() {
        return "flatpak";
    }
    if std::env::var_os("SNAP").is_some() {
        return "snap";
    }
    if std::env::var_os("APPIMAGE").is_some() {
        return "appimage";
    }
    match tauri::utils::platform::bundle_type() {
        Some(tauri::utils::config::BundleType::AppImage) => "appimage",
        Some(tauri::utils::config::BundleType::Deb) => "deb",
        Some(tauri::utils::config::BundleType::Nsis) => "nsis",
        Some(tauri::utils::config::BundleType::Msi) => "msi",
        _ => "other",
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[tauri::command]
fn open_release_url(url: String) -> Result<(), String> {
    const ALLOWED_PREFIX: &str = "https://github.com/LawObare/Bookley/releases/";
    if !url.starts_with(ALLOWED_PREFIX)
        || !url
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, ':' | '/' | '.' | '_' | '-' | '~'))
    {
        return Err("Invalid release URL".to_string());
    }

    #[cfg(target_os = "linux")]
    let mut cmd = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(&url);
        c
    };
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = std::process::Command::new("open");
        c.arg(&url);
        c
    };
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = std::process::Command::new("cmd");
        c.args(["/C", "start", "", &url]);
        c
    };

    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Failed to open browser: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_fs::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            desktop_install_kind,
            open_release_url
        ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running Bookley");
}
