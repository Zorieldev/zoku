fn main() {
    println!("cargo:rustc-check-cfg=cfg(zoku_local_tracking_tests)");
    let local_tracking_tests = std::path::Path::new("../TEST/player_tracking.rs");
    println!("cargo:rerun-if-changed={}", local_tracking_tests.display());
    if local_tracking_tests.is_file() {
        println!("cargo:rustc-cfg=zoku_local_tracking_tests");
    }
    tauri_build::build()
}
