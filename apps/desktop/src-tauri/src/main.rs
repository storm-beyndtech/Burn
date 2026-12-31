//! Burn as a desktop app (ADR-012): the workstation in a window of its own, on a case folder of
//! this machine. The folder is held here. The page never learns where it is or names another.

// A release build opens no console beside its window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod chain;
mod folder;
mod vault;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use chain::{About, Ask, Chain, Done, Known, Progress};
use folder::{Entry, Refusal, failed};
use serde::Serialize;
use tauri::ipc::{Channel, Response};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use vault::Vault;

/// The folder of the open case.
#[derive(Default)]
struct Open(Mutex<Option<PathBuf>>);

impl Open {
    fn set(&self, root: PathBuf) {
        *self.0.lock().unwrap_or_else(|broken| broken.into_inner()) = Some(root);
    }
    fn root(&self) -> Result<PathBuf, Refusal> {
        let open = self.0.lock().unwrap_or_else(|broken| broken.into_inner());
        open.clone().ok_or_else(|| failed("", "no case is open"))
    }
}

/// What the page is told of a folder: its name, and an id its layout is kept under.
#[derive(Serialize)]
struct Folder {
    id: String,
    name: String,
}

impl Folder {
    fn of(root: &Path) -> Self {
        // FNV-1a: the same folder has the same id in every version of Burn.
        let id = root
            .as_os_str()
            .as_encoded_bytes()
            .iter()
            .fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| {
                (hash ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3)
            });
        let name = root.file_name().unwrap_or(root.as_os_str());
        Self {
            id: format!("{id:016x}"),
            name: name.to_string_lossy().into_owned(),
        }
    }
}

/// Where the last folder is kept between runs.
fn note(app: &AppHandle) -> Result<PathBuf, String> {
    let folder = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(folder.join("last-case.txt"))
}

/// Has the user pick a case folder. None when they change their mind.
#[tauri::command(async)]
fn pick_case(
    app: AppHandle,
    window: WebviewWindow,
    open: State<'_, Open>,
) -> Result<Option<Folder>, String> {
    // The window waits for it, so there is never a second one.
    let picker = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open a case folder");
    let Some(picked) = picker.blocking_pick_folder() else {
        return Ok(None);
    };
    let root = picked.into_path().map_err(|e| e.to_string())?;
    open_at(&app, &open, root).map(Some)
}

/// Opens a folder, and again at the next start.
fn open_at(app: &AppHandle, open: &Open, root: PathBuf) -> Result<Folder, String> {
    let note = note(app)?;
    let path = root.to_str().ok_or("the folder's name isn't readable")?;
    if let Some(folder) = note.parent() {
        fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    }
    fs::write(&note, path).map_err(|e| e.to_string())?;
    let folder = Folder::of(&root);
    open.set(root);
    Ok(folder)
}

/// The folder that was open last, opened again. None the first time.
#[tauri::command(async)]
fn last_case(app: AppHandle, open: State<'_, Open>) -> Result<Option<Folder>, String> {
    let Ok(path) = fs::read_to_string(note(&app)?) else {
        return Ok(None);
    };
    let root = PathBuf::from(path);
    let folder = Folder::of(&root);
    if !root.is_dir() {
        return Err(format!("the folder {} isn't there any more", folder.name));
    }
    open.set(root);
    Ok(Some(folder))
}

#[tauri::command(async)]
fn list_files(open: State<'_, Open>) -> Result<Vec<Entry>, Refusal> {
    folder::list(&open.root()?)
}

#[tauri::command(async)]
fn read_file(path: &str, open: State<'_, Open>) -> Result<Response, Refusal> {
    folder::read(&open.root()?, path).map(Response::new)
}

/// The user's RPC endpoint, by its provider's name. None until they give one.
#[tauri::command(async)]
fn endpoint(chain: State<'_, Chain>) -> Known {
    chain.endpoint()
}

#[tauri::command(async)]
fn forget_endpoint(chain: State<'_, Chain>) -> Result<(), String> {
    chain.forget_endpoint()
}

#[tauri::command(async)]
fn use_endpoint(url: &str, chain: State<'_, Chain>) -> Result<About, String> {
    chain.use_endpoint(url)
}

/// Reads a wallet or a transaction into a new case, or into the open one. A new case isn't opened
/// yet: the page is still on the other.
#[tauri::command(async)]
fn read_chain(
    app: AppHandle,
    ask: Ask,
    on_progress: Channel<Progress>,
    open: State<'_, Open>,
    chain: State<'_, Chain>,
) -> Result<Done, String> {
    let folder = match &ask.name {
        Some(name) => {
            // Not in Documents: on many machines that is OneDrive, and a case would leave this one.
            let home = app.path().home_dir().map_err(|e| e.to_string())?;
            chain::place(&home.join("Burn"), name)?
        }
        None => open.root().map_err(|_| "No case is open.")?,
    };
    let done = chain.read(&ask, &folder, |progress| {
        // A page that has gone hears nothing, and what is read is kept all the same.
        let _ = on_progress.send(progress);
    })?;
    *chain.made.lock().unwrap_or_else(|e| e.into_inner()) = ask.name.is_some().then_some(folder);
    Ok(done)
}

#[tauri::command(async)]
fn stop_reading(chain: State<'_, Chain>) {
    chain.stop();
}

/// Opens the case that was just read. When it was read into the open one, that one stays.
#[tauri::command(async)]
fn open_read(app: AppHandle, open: State<'_, Open>, chain: State<'_, Chain>) -> Result<(), String> {
    let made = chain.made.lock().unwrap_or_else(|e| e.into_inner()).take();
    match made {
        Some(folder) => open_at(&app, &open, folder).map(|_| ()),
        None => Ok(()),
    }
}

fn main() {
    let context = tauri::generate_context!();
    let vault = Vault::new(&context.config().identifier);
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Open::default())
        .manage(Chain::new(vault))
        .invoke_handler(tauri::generate_handler![
            pick_case,
            last_case,
            list_files,
            read_file,
            endpoint,
            use_endpoint,
            forget_endpoint,
            read_chain,
            stop_reading,
            open_read
        ])
        .run(context)
        .expect("Burn could not open its window");
}
