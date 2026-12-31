/// What the page may ask for. Each is refused until a capability allows it (`capabilities/`).
const COMMANDS: &[&str] = &[
    "pick_case",
    "last_case",
    "list_files",
    "read_file",
    "endpoint",
    "use_endpoint",
    "forget_endpoint",
    "read_chain",
    "stop_reading",
    "open_read",
];

fn main() {
    let manifest = tauri_build::AppManifest::new().commands(COMMANDS);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("the app's capabilities and commands agree");
}
