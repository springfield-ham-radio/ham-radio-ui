mod channel_pack_fetch;
mod hamqth;
mod menu_capture;
mod radio_image_backup;
mod radio_modules;
mod sniffer_local;
mod sniffer_ssh;
mod sqlite_transaction;
mod zoom;

#[cfg(target_os = "macos")]
use tauri::menu::{AboutMetadata, WINDOW_SUBMENU_ID};
use tauri::menu::{Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu};
use tauri::Emitter;
use tauri::Manager;
use tauri::RunEvent;
use tauri_plugin_sql::{Migration, MigrationKind};
use tauri_plugin_window_state::StateFlags;

fn find_menu_in_items<R: tauri::Runtime>(
    items: &[MenuItemKind<R>],
    id: &str,
) -> Option<MenuItem<R>> {
    for item in items {
        match item {
            MenuItemKind::MenuItem(menu_item) if menu_item.id().as_ref() == id => {
                return Some(menu_item.clone());
            }
            MenuItemKind::Submenu(submenu) => {
                if let Ok(children) = submenu.items() {
                    if let Some(found) = find_menu_in_items(&children, id) {
                        return Some(found);
                    }
                }
            }
            _ => {}
        }
    }

    None
}

fn find_menu_item<R: tauri::Runtime>(menu: &Menu<R>, id: &str) -> Option<MenuItem<R>> {
    let items = menu.items().ok()?;
    find_menu_in_items(&items, id)
}

fn build_menu<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> tauri::Result<Menu<R>> {
    let preferences =
        MenuItem::with_id(app, "preferences", "Settings...", true, Some("CmdOrCtrl+,"))?;
    let check_updates = MenuItem::with_id(
        app,
        "check-for-updates",
        "Check for Updates...",
        true,
        None::<&str>,
    )?;
    let whats_new = MenuItem::with_id(app, "whats-new", "What's New...", true, None::<&str>)?;
    // Menu ids and accelerators match the import/export registry
    // (`app/importExport/ids.ts`). The webview looks the entry up by id.
    let open_memory = MenuItem::with_id(
        app,
        "open-memory",
        OPEN_MEMORY_LABEL,
        true,
        Some("CmdOrCtrl+O"),
    )?;
    let save_memory = MenuItem::with_id(app, "save-memory", "Save", true, Some("CmdOrCtrl+S"))?;
    let save_memory_as = MenuItem::with_id(
        app,
        "save-memory-as",
        "Save As...",
        true,
        Some("CmdOrCtrl+Shift+S"),
    )?;
    // Shift+R is WebView2's hard reload (Ctrl+Shift+R) while browser accelerator
    // keys stay enabled. Shift+D does not collide with that, with macOS window
    // shortcuts, or with the File / Edit / View accelerators.
    let read_from_radio = MenuItem::with_id(
        app,
        "read-from-radio",
        "Read from Radio...",
        true,
        Some("CmdOrCtrl+Shift+D"),
    )?;
    // Shift+W is the macOS close-window / close-all convention. Shift+U matches
    // CHIRP's Upload and is not a Tauri, macOS, or Windows default.
    let write_to_radio = MenuItem::with_id(
        app,
        "write-to-radio",
        "Write to Radio...",
        true,
        Some("CmdOrCtrl+Shift+U"),
    )?;
    let show_backups = MenuItem::with_id(app, "show-backups", "Show Backups", true, None::<&str>)?;
    let print_channels =
        MenuItem::with_id(app, "print-channels", "Print...", true, Some("CmdOrCtrl+P"))?;
    // Alt chords keep Edit → Undo/Redo on CmdOrCtrl+Z for text fields. The webview
    // handles plain CmdOrCtrl+Z outside fields; these accelerators mirror memory undo.
    let undo_memory = MenuItem::with_id(
        app,
        "undo-memory",
        "Undo Memory",
        false,
        Some("CmdOrCtrl+Alt+Z"),
    )?;
    let redo_memory = MenuItem::with_id(
        app,
        "redo-memory",
        "Redo Memory",
        false,
        Some("CmdOrCtrl+Alt+Shift+Z"),
    )?;
    let radio_menu = Submenu::with_items(
        app,
        "Radio",
        true,
        &[
            &read_from_radio,
            &write_to_radio,
            &PredefinedMenuItem::separator(app)?,
            &undo_memory,
            &redo_memory,
        ],
    )?;

    let edit_undo = MenuItem::with_id(app, "edit-undo", "Undo", true, Some("CmdOrCtrl+Z"))?;
    let edit_redo = MenuItem::with_id(
        app,
        "edit-redo",
        "Redo",
        true,
        Some(if cfg!(target_os = "macos") {
            "CmdOrCtrl+Shift+Z"
        } else {
            "CmdOrCtrl+Y"
        }),
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &edit_undo,
            &edit_redo,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let zoom_in = MenuItem::with_id(app, "zoom-in", "Zoom In", true, Some("CmdOrCtrl+="))?;
    let zoom_out = MenuItem::with_id(app, "zoom-out", "Zoom Out", true, Some("CmdOrCtrl+-"))?;
    let zoom_reset =
        MenuItem::with_id(app, "zoom-reset", "Zoom to 100%", true, Some("CmdOrCtrl+0"))?;
    let toggle_sidebar = MenuItem::with_id(
        app,
        "toggle-sidebar",
        "Toggle Sidebar",
        true,
        Some("CmdOrCtrl+\\"),
    )?;
    let pop_out_radio = MenuItem::with_id(app, "pop-out-radio", "Pop Out Radio", true, None::<&str>)?;
    let view_menu = Submenu::with_items(
        app,
        "View",
        true,
        &[&toggle_sidebar, &PredefinedMenuItem::separator(app)?, &zoom_in, &zoom_out, &zoom_reset],
    )?;
    let app_quit = MenuItem::with_id(app, "app-quit", "Quit HamBench", true, Some("CmdOrCtrl+Q"))?;

    #[cfg(target_os = "macos")]
    {
        let app_menu = Submenu::with_items(
            app,
            "HamBench",
            true,
            &[
                &PredefinedMenuItem::about(
                    app,
                    None,
                    Some(AboutMetadata {
                        credits: Some("By KF5UFJ".into()),
                        ..Default::default()
                    }),
                )?,
                &PredefinedMenuItem::separator(app)?,
                &preferences,
                &check_updates,
                &whats_new,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::hide(app, None)?,
                &PredefinedMenuItem::hide_others(app, None)?,
                &PredefinedMenuItem::show_all(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &app_quit,
            ],
        )?;

        let file_menu = Submenu::with_items(
            app,
            "File",
            true,
            &[
                &open_memory,
                &save_memory,
                &save_memory_as,
                &PredefinedMenuItem::separator(app)?,
                &show_backups,
                &PredefinedMenuItem::separator(app)?,
                &print_channels,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::close_window(app, None)?,
            ],
        )?;

        let window_menu = Submenu::with_id_and_items(
            app,
            WINDOW_SUBMENU_ID,
            "Window",
            true,
            &[
                &PredefinedMenuItem::minimize(app, None)?,
                &PredefinedMenuItem::maximize(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &pop_out_radio,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::close_window(app, None)?,
            ],
        )?;

        Menu::with_items(
            app,
            &[
                &app_menu,
                &file_menu,
                &radio_menu,
                &edit_menu,
                &view_menu,
                &window_menu,
            ],
        )
    }

    #[cfg(not(target_os = "macos"))]
    {
        let file_menu = Submenu::with_items(
            app,
            "File",
            true,
            &[
                &open_memory,
                &save_memory,
                &save_memory_as,
                &PredefinedMenuItem::separator(app)?,
                &show_backups,
                &PredefinedMenuItem::separator(app)?,
                &print_channels,
                &PredefinedMenuItem::separator(app)?,
                &preferences,
                &check_updates,
                &whats_new,
                &PredefinedMenuItem::separator(app)?,
                &app_quit,
            ],
        )?;

        Menu::with_items(app, &[&file_menu, &radio_menu, &edit_menu, &view_menu])
    }
}

fn emit_menu_event(app: &tauri::AppHandle, event_name: &str) {
    if let Err(error) = app.emit(event_name, ()) {
        log::error!("Failed to emit {event_name}: {error}");
    }
}

#[tauri::command]
fn set_radio_memory_menu_state(
    app: tauri::AppHandle,
    undo_enabled: bool,
    redo_enabled: bool,
    undo_title: String,
    redo_title: String,
) -> Result<(), String> {
    let menu = app
        .menu()
        .ok_or_else(|| "Application menu is not available".to_string())?;
    let undo = find_menu_item(&menu, "undo-memory")
        .ok_or_else(|| "Undo Memory menu item is missing".to_string())?;
    let redo = find_menu_item(&menu, "redo-memory")
        .ok_or_else(|| "Redo Memory menu item is missing".to_string())?;

    undo.set_text(undo_title)
        .map_err(|error| error.to_string())?;
    undo.set_enabled(undo_enabled)
        .map_err(|error| error.to_string())?;
    redo.set_text(redo_title)
        .map_err(|error| error.to_string())?;
    redo.set_enabled(redo_enabled)
        .map_err(|error| error.to_string())?;

    Ok(())
}

/// The file a save should replace: symlinks resolved, so the link survives and the temp file lands
/// on the same volume as its target. A path that does not exist yet is used as given.
fn resolve_text_save_path(path: &str) -> Result<std::path::PathBuf, String> {
    let path = std::path::Path::new(path);

    match std::fs::canonicalize(path) {
        Ok(target) if target.is_dir() => Err("The path is a directory".into()),
        Ok(target) => Ok(target),
        Err(_) if path.symlink_metadata().is_ok() => Err("The link points to a file that does not exist".into()),
        Err(_) => Ok(path.to_path_buf()),
    }
}

/// Write to a temp file beside the target, then rename over it, so a failed save never leaves a
/// half-written file. An existing target must be writable and keeps its permissions.
fn write_text_file_atomic(path: &str, contents: &str) -> Result<(), String> {
    use std::io::Write;

    let target = resolve_text_save_path(path)?;
    let file_name = target
        .file_name()
        .ok_or_else(|| "Invalid file path".to_string())?;
    let temp_path = target.with_file_name(format!("{}.tmp-{}", file_name.to_string_lossy(), std::process::id()));
    let existing = std::fs::metadata(&target).ok().map(|metadata| metadata.permissions());

    if existing.as_ref().is_some_and(|permissions| permissions.readonly()) {
        return Err("The file is read-only".into());
    }

    remove_temp_on_error(&temp_path, || {
        let mut file = std::fs::File::create(&temp_path)?;
        file.write_all(contents.as_bytes())?;
        file.sync_all()?;
        drop(file);

        if let Some(permissions) = existing {
            std::fs::set_permissions(&temp_path, permissions)?;
        }

        std::fs::rename(&temp_path, &target)
    })
}

fn remove_temp_on_error(
    temp_path: &std::path::Path,
    write: impl FnOnce() -> std::io::Result<()>,
) -> Result<(), String> {
    write().map_err(|error| {
        let _ = std::fs::remove_file(temp_path);
        error.to_string()
    })
}

#[tauri::command]
fn save_text_file(path: String, contents: String) -> Result<(), String> {
    write_text_file_atomic(&path, &contents)
}

const OPEN_MEMORY_LABEL: &str = "Open Memory...";
const OPEN_DRIVER_LABEL: &str = "Open Driver...";

/// File → Open label for the webview's file menu mode: `memory` everywhere, `driver` on /driver.
fn open_menu_label(mode: &str) -> Result<&'static str, String> {
    match mode {
        "memory" => Ok(OPEN_MEMORY_LABEL),
        "driver" => Ok(OPEN_DRIVER_LABEL),
        other => Err(format!("Unknown file menu mode: {other}")),
    }
}

#[tauri::command]
fn set_open_memory_menu_label(app: tauri::AppHandle, mode: String) -> Result<(), String> {
    let label = open_menu_label(&mode)?;
    let menu = app
        .menu()
        .ok_or_else(|| "Application menu is not available".to_string())?;
    let item = find_menu_item(&menu, "open-memory")
        .ok_or_else(|| "Open Memory menu item is missing".to_string())?;
    item.set_text(label).map_err(|error| error.to_string())
}

#[tauri::command]
fn save_binary_file(path: String, contents: Vec<u8>) -> Result<(), String> {
    if let Some(parent) = std::path::Path::new(&path).parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }

    std::fs::write(&path, contents).map_err(|error| error.to_string())
}

#[tauri::command]
fn load_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|error| error.to_string())
}

#[tauri::command]
fn load_binary_file(path: String) -> Result<Vec<u8>, String> {
    let bytes = std::fs::read(&path).map_err(|error| error.to_string())?;

    if bytes.is_empty() {
        return Err("The file is empty".into());
    }

    Ok(bytes)
}

/// RepeaterBook requires an identifying User-Agent.
/// https://www.repeaterbook.com/wiki/doku.php?id=api
fn repeaterbook_user_agent() -> String {
    format!(
        "HamBench/{} (+https://github.com/springfield-ham-radio/ham-radio-ui)",
        env!("CARGO_PKG_VERSION")
    )
}

fn repeaterbook_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(repeaterbook_user_agent())
        .build()
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn fetch_repeaterbook_search(url: String) -> Result<String, String> {
    let parsed = url::Url::parse(&url).map_err(|error| error.to_string())?;

    if parsed.scheme() != "https" || parsed.host_str() != Some("www.repeaterbook.com") {
        return Err("RepeaterBook lookup URL is not allowed".into());
    }

    if parsed.path() != "/repeaters/location_search.php" {
        return Err("RepeaterBook lookup URL is not allowed".into());
    }

    let response = repeaterbook_client()?
        .get(parsed)
        .send()
        .await
        .map_err(|error| error.to_string())?;

    if !response.status().is_success() {
        return Err(format!(
            "RepeaterBook lookup failed: HTTP {}",
            response.status()
        ));
    }

    let bytes = response.bytes().await.map_err(|error| error.to_string())?;
    String::from_utf8(bytes.to_vec()).map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "create_saved_channels",
            sql: r#"
CREATE TABLE saved_channels (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT,
  transmit_frequency INTEGER NOT NULL,
  receive_frequency INTEGER NOT NULL,
  transmit_tone INTEGER NOT NULL,
  transmit_tone_type TEXT NOT NULL,
  receive_tone INTEGER NOT NULL,
  receive_tone_type TEXT NOT NULL,
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_saved_channels_name ON saved_channels(name);
CREATE INDEX idx_saved_channels_rx ON saved_channels(receive_frequency);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_radio_models",
            sql: r#"
CREATE TABLE radio_models (
  model_id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  manufacturer TEXT NOT NULL,
  version TEXT NOT NULL,
  description TEXT NOT NULL,
  capabilities TEXT NOT NULL,
  source TEXT NOT NULL,
  source_path TEXT,
  config_json TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_radio_models_manufacturer ON radio_models(manufacturer);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "create_station_log_qsos",
            sql: r#"
CREATE TABLE station_log_qsos (
  id TEXT PRIMARY KEY NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  their_callsign TEXT NOT NULL,
  frequency_hz INTEGER,
  band TEXT,
  mode TEXT NOT NULL,
  submode TEXT,
  rst_sent TEXT,
  rst_received TEXT,
  their_name TEXT,
  their_qth TEXT,
  their_gridsquare TEXT,
  tx_power_watts REAL,
  comment TEXT,
  operator_callsign TEXT,
  station_callsign TEXT,
  my_gridsquare TEXT,
  adif_extra TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_station_log_qsos_started_at ON station_log_qsos(started_at DESC);
CREATE INDEX idx_station_log_qsos_callsign ON station_log_qsos(their_callsign);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "create_imported_repeaters",
            sql: r#"
CREATE TABLE imported_repeaters (
  id TEXT PRIMARY KEY NOT NULL,
  source_key TEXT NOT NULL UNIQUE,
  source_format TEXT NOT NULL,
  callsign TEXT NOT NULL,
  city TEXT,
  county TEXT,
  state TEXT,
  country TEXT,
  landmark TEXT,
  receive_frequency INTEGER NOT NULL,
  transmit_frequency INTEGER NOT NULL,
  transmit_tone INTEGER NOT NULL,
  transmit_tone_type TEXT NOT NULL,
  receive_tone INTEGER NOT NULL,
  receive_tone_type TEXT NOT NULL,
  use_type TEXT,
  operational_status TEXT,
  modes TEXT,
  notes TEXT,
  latitude REAL,
  longitude REAL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_imported_repeaters_callsign ON imported_repeaters(callsign);
CREATE INDEX idx_imported_repeaters_rx ON imported_repeaters(receive_frequency);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "add_saved_channels_kind",
            sql: r#"
ALTER TABLE saved_channels ADD COLUMN kind TEXT NOT NULL DEFAULT 'channel';
CREATE INDEX idx_saved_channels_kind ON saved_channels(kind);
DROP TABLE IF EXISTS imported_repeaters;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "create_channel_groups",
            sql: r#"
CREATE TABLE channel_groups (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_channel_groups_name ON channel_groups(name COLLATE NOCASE);
CREATE TABLE channel_group_members (
  group_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  PRIMARY KEY (group_id, channel_id)
);
CREATE INDEX idx_channel_group_members_channel ON channel_group_members(channel_id);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add_saved_channels_repeater_status",
            sql: r#"
ALTER TABLE saved_channels ADD COLUMN use_type TEXT;
ALTER TABLE saved_channels ADD COLUMN on_air INTEGER;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "add_saved_channels_callsign",
            sql: "ALTER TABLE saved_channels ADD COLUMN callsign TEXT;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "add_station_log_qsl",
            sql: r#"
ALTER TABLE station_log_qsos ADD COLUMN qsl_sent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE station_log_qsos ADD COLUMN qsl_rcvd INTEGER NOT NULL DEFAULT 0;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "add_station_log_rig_antenna",
            sql: r#"
ALTER TABLE station_log_qsos ADD COLUMN my_rig TEXT;
ALTER TABLE station_log_qsos ADD COLUMN my_antenna TEXT;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "add_trip_groups_and_channel_coordinates",
            sql: r#"
ALTER TABLE saved_channels ADD COLUMN latitude REAL;
ALTER TABLE saved_channels ADD COLUMN longitude REAL;
ALTER TABLE channel_groups ADD COLUMN kind TEXT NOT NULL DEFAULT 'group';
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "add_saved_channels_linked_nodes",
            sql: r#"
ALTER TABLE saved_channels ADD COLUMN allstar_node TEXT;
ALTER TABLE saved_channels ADD COLUMN echolink_node TEXT;
ALTER TABLE saved_channels ADD COLUMN irlp_node TEXT;
ALTER TABLE saved_channels ADD COLUMN wires_node TEXT;
ALTER TABLE saved_channels ADD COLUMN allstar_linked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saved_channels ADD COLUMN echolink_linked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saved_channels ADD COLUMN irlp_linked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saved_channels ADD COLUMN wires_linked INTEGER NOT NULL DEFAULT 0;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "clear_null_island_channel_coordinates",
            sql: "UPDATE saved_channels SET latitude = NULL, longitude = NULL WHERE latitude = 0 AND longitude = 0;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 14,
            description: "add_saved_channel_repeater_record",
            sql: r#"
-- City, county, state, country, landmark, and modes used to be folded into notes
-- (for example 'Austin, Texas · FM AllStar EchoLink · Digital access 293').
-- Those notes are not split here. City text contains commas and dashes, modes are
-- free text, and the separator can appear in notes an operator wrote, so a
-- mechanical parse would mis-file that text. Existing notes stay as written.
-- Coordinates stay in latitude/longitude from migration 11. Blank coordinates and
-- the exact pair (0, 0) remain unlocated; this migration does not add coordinate columns.
ALTER TABLE saved_channels ADD COLUMN source_key TEXT;
ALTER TABLE saved_channels ADD COLUMN source_format TEXT;
ALTER TABLE saved_channels ADD COLUMN city TEXT;
ALTER TABLE saved_channels ADD COLUMN county TEXT;
ALTER TABLE saved_channels ADD COLUMN state TEXT;
ALTER TABLE saved_channels ADD COLUMN country TEXT;
ALTER TABLE saved_channels ADD COLUMN landmark TEXT;
ALTER TABLE saved_channels ADD COLUMN modes TEXT;
ALTER TABLE saved_channels ADD COLUMN last_update TEXT;
CREATE INDEX idx_saved_channels_source_key ON saved_channels(source_key);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 15,
            description: "add_station_log_qso_coordinates",
            sql: r#"
ALTER TABLE station_log_qsos ADD COLUMN latitude REAL;
ALTER TABLE station_log_qsos ADD COLUMN longitude REAL;
ALTER TABLE station_log_qsos ADD COLUMN my_latitude REAL;
ALTER TABLE station_log_qsos ADD COLUMN my_longitude REAL;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 16,
            description: "add_channel_pack_metadata",
            sql: r#"
ALTER TABLE channel_groups ADD COLUMN pack_id TEXT;
ALTER TABLE channel_groups ADD COLUMN description TEXT;
ALTER TABLE channel_groups ADD COLUMN author TEXT;
ALTER TABLE channel_groups ADD COLUMN pack_version TEXT;
ALTER TABLE channel_groups ADD COLUMN pack_updated TEXT;
ALTER TABLE channel_groups ADD COLUMN pack_source_url TEXT;
ALTER TABLE saved_channels ADD COLUMN pack_channel_id TEXT;
CREATE INDEX idx_channel_groups_pack_id ON channel_groups(pack_id);
CREATE INDEX idx_saved_channels_pack_channel_id ON saved_channels(pack_channel_id);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 17,
            description: "create_aprs_stations",
            sql: r#"
CREATE TABLE aprs_stations (
  callsign TEXT PRIMARY KEY NOT NULL,
  first_heard_at INTEGER NOT NULL,
  last_heard_at INTEGER NOT NULL,
  packet_count INTEGER NOT NULL DEFAULT 0,
  last_heard_direct_at INTEGER,
  last_heard_digi_at INTEGER,
  last_digipeater TEXT,
  last_heard_internet_at INTEGER,
  last_gate TEXT,
  latitude REAL,
  longitude REAL,
  position_heard_at INTEGER,
  symbol_table TEXT,
  symbol_code TEXT,
  comment TEXT,
  comment_heard_at INTEGER,
  last_path TEXT,
  last_raw TEXT,
  extras TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_aprs_stations_last_heard ON aprs_stations(last_heard_at DESC);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 18,
            description: "add_saved_channels_dcs_polarity",
            sql: r#"
ALTER TABLE saved_channels ADD COLUMN transmit_dcs_polarity TEXT;
ALTER TABLE saved_channels ADD COLUMN receive_dcs_polarity TEXT;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 19,
            description: "add_aprs_objects",
            sql: r#"
ALTER TABLE aprs_stations ADD COLUMN entry_kind TEXT;
ALTER TABLE aprs_stations ADD COLUMN object_name TEXT;
ALTER TABLE aprs_stations ADD COLUMN sender TEXT;
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 20,
            description: "add_callsign_names",
            sql: r#"
CREATE TABLE callsign_names (
  callsign   TEXT PRIMARY KEY NOT NULL,
  name       TEXT,
  kind       TEXT,
  city       TEXT,
  state      TEXT,
  source     TEXT NOT NULL,
  not_found  INTEGER NOT NULL DEFAULT 0,
  fetched_at INTEGER NOT NULL
);
"#,
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(tauri_plugin_serialplugin::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_os::init())
        // Do not persist VISIBLE: a saved hidden state would keep the window hidden forever.
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(
                    StateFlags::SIZE
                        | StateFlags::POSITION
                        | StateFlags::MAXIMIZED
                        | StateFlags::FULLSCREEN,
                )
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:ham-radio.db", migrations)
                .build(),
        )
        .manage(zoom::ZoomState::default())
        .manage(sniffer_local::SnifferLocalState::default())
        .invoke_handler(tauri::generate_handler![
            set_radio_memory_menu_state,
            set_open_memory_menu_label,
            zoom::zoom_in_command,
            zoom::zoom_out_command,
            zoom::zoom_reset_command,
            zoom::zoom_by_command,
            save_text_file,
            save_binary_file,
            load_text_file,
            load_binary_file,
            sqlite_transaction::execute_sqlite_transaction,
            radio_image_backup::radio_image_backups_directory,
            radio_image_backup::open_radio_image_backups_directory,
            radio_image_backup::list_radio_image_backups,
            radio_image_backup::save_radio_image_backup,
            radio_image_backup::load_radio_image_backup,
            radio_image_backup::delete_radio_image_backups,
            radio_image_backup::read_radio_image_backup_index,
            radio_image_backup::write_radio_image_backup_index,
            menu_capture::menu_capture_load_session,
            menu_capture::menu_capture_save_session,
            menu_capture::menu_capture_save_baseline,
            menu_capture::menu_capture_load_baseline,
            menu_capture::menu_capture_save_step_image,
            menu_capture::menu_capture_load_step_image,
            menu_capture::menu_capture_delete_images,
            menu_capture::menu_capture_discard_session,
            fetch_repeaterbook_search,
            hamqth::hamqth_key_set,
            hamqth::hamqth_key_status,
            hamqth::hamqth_key_delete,
            hamqth::hamqth_lookup,
            hamqth::hamqth_test,
            channel_pack_fetch::fetch_channel_pack,
            radio_modules::download_and_install_radio_module,
            radio_modules::sha256_file,
            radio_modules::install_radio_module_from_zip,
            radio_modules::list_installed_radio_module_versions,
            radio_modules::list_installed_radio_module_configs,
            radio_modules::uninstall_radio_module,
            radio_modules::commit_radio_module_replace,
            radio_modules::rollback_radio_module_replace,
            radio_modules::migrate_legacy_manufacturer_radio_modules,
            sniffer_ssh::check_remote_sniffer_host,
            sniffer_ssh::install_remote_sniffer,
            sniffer_ssh::start_remote_sniffer,
            sniffer_ssh::stop_remote_sniffer,
            sniffer_ssh::fetch_remote_sniffer_capture,
            sniffer_ssh::remote_sniffer_status,
            sniffer_local::classify_serial_path_command,
            sniffer_local::create_local_sniffer_pair,
            sniffer_local::destroy_local_sniffer_pair,
            sniffer_local::local_sniffer_pair_status,
            sniffer_local::expand_user_path,
            sniffer_local::ensure_sniffer_capture_dir,
            sniffer_local::mark_sniffer_process_external,
            sniffer_local::hambench_owns_sniffer_child_command,
        ])
        .menu(build_menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "preferences" => emit_menu_event(app, "open-preferences"),
            "check-for-updates" => emit_menu_event(app, "check-for-updates"),
            "whats-new" => emit_menu_event(app, "open-whats-new"),
            "open-memory" => emit_menu_event(app, "open-memory"),
            "save-memory" => emit_menu_event(app, "save-memory"),
            "save-memory-as" => emit_menu_event(app, "save-memory-as"),
            "read-from-radio" => emit_menu_event(app, "read-from-radio"),
            "write-to-radio" => emit_menu_event(app, "write-to-radio"),
            "show-backups" => emit_menu_event(app, "show-backups"),
            "print-channels" => emit_menu_event(app, "print-channels"),
            "edit-undo" => emit_menu_event(app, "edit-undo"),
            "edit-redo" => emit_menu_event(app, "edit-redo"),
            "undo-memory" => emit_menu_event(app, "undo-memory"),
            "redo-memory" => emit_menu_event(app, "redo-memory"),
            "zoom-in" => {
                if let Err(error) = zoom::zoom_in(app) {
                    log::error!("Failed to zoom in: {error}");
                }
            }
            "zoom-out" => {
                if let Err(error) = zoom::zoom_out(app) {
                    log::error!("Failed to zoom out: {error}");
                }
            }
            "zoom-reset" => {
                if let Err(error) = zoom::zoom_reset(app) {
                    log::error!("Failed to reset zoom: {error}");
                }
            }
            "toggle-sidebar" => emit_menu_event(app, "toggle-sidebar"),
            "pop-out-radio" => emit_menu_event(app, "pop-out-radio"),
            "app-quit" => emit_menu_event(app, "app-quit"),
            _ => {}
        })
        .setup(|app| {
            #[cfg(debug_assertions)]
            {
                // The crate default listens on 0.0.0.0. Dev builds bind loopback only.
                app.handle().plugin(
                    tauri_plugin_mcp_bridge::Builder::new()
                        .bind_address("127.0.0.1")
                        .build(),
                )?;
            }

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let main_window = app
                .get_webview_window("main")
                .ok_or("main window not found")?;
            main_window.show()?;
            main_window.set_focus()?;
            // Windows created at runtime must also be built hidden and shown after build().

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if matches!(event, RunEvent::Exit) {
                sniffer_local::cleanup_on_exit(app_handle);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{open_menu_label, remove_temp_on_error, repeaterbook_client, repeaterbook_user_agent, write_text_file_atomic};
    use std::fs;
    use std::path::PathBuf;

    fn temp_fixture_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hambench-save-text-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temp dir");
        dir
    }

    #[test]
    fn save_text_file_replaces_content_and_leaves_no_temp_file() {
        let dir = temp_fixture_dir("replace");
        let target = dir.join("driver.json");
        fs::write(&target, "original").expect("seed");

        write_text_file_atomic(target.to_str().unwrap(), "updated").expect("save");

        assert_eq!(fs::read_to_string(&target).expect("read"), "updated");
        assert!(temp_files_in(&dir).is_empty());
    }

    fn temp_files_in(dir: &PathBuf) -> Vec<String> {
        fs::read_dir(dir)
            .unwrap()
            .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
            .filter(|name| name.contains(".tmp-"))
            .collect()
    }

    #[test]
    fn save_text_file_refuses_read_only_target() {
        let dir = temp_fixture_dir("readonly");
        let target = dir.join("driver.json");
        fs::write(&target, "keep me").expect("seed");
        let mut permissions = fs::metadata(&target).expect("meta").permissions();
        permissions.set_readonly(true);
        fs::set_permissions(&target, permissions.clone()).expect("chmod");

        let error = write_text_file_atomic(target.to_str().unwrap(), "new").expect_err("readonly");

        assert_eq!(error, "The file is read-only");
        assert_eq!(fs::read_to_string(&target).expect("read"), "keep me");
        assert!(temp_files_in(&dir).is_empty());

        #[allow(clippy::permissions_set_readonly_false)]
        permissions.set_readonly(false);
        fs::set_permissions(&target, permissions).expect("restore");
    }

    #[test]
    fn save_text_file_creates_a_new_file() {
        let dir = temp_fixture_dir("create");
        let target = dir.join("new.json");

        write_text_file_atomic(target.to_str().unwrap(), "{}").expect("save");

        assert_eq!(fs::read_to_string(&target).expect("read"), "{}");
        assert!(temp_files_in(&dir).is_empty());
    }

    #[test]
    fn save_text_file_fails_cleanly_when_the_folder_is_missing() {
        let dir = temp_fixture_dir("write-fails");
        let missing_parent = dir.join("gone").join("driver.json");

        write_text_file_atomic(missing_parent.to_str().unwrap(), "{}").expect_err("no parent");

        assert!(temp_files_in(&dir).is_empty());
    }

    #[test]
    fn save_text_file_removes_the_temp_file_when_a_later_step_fails() {
        let dir = temp_fixture_dir("late-failure");
        let temp = dir.join("driver.json.tmp-1");

        let error = remove_temp_on_error(&temp, || {
            fs::write(&temp, "partial")?;
            Err(std::io::Error::other("rename failed"))
        })
        .expect_err("fails");

        assert_eq!(error, "rename failed");
        assert!(temp_files_in(&dir).is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn save_text_file_writes_through_a_symlink() {
        let dir = temp_fixture_dir("symlink");
        let real = dir.join("real").join("driver.json");
        fs::create_dir_all(real.parent().unwrap()).expect("real dir");
        fs::write(&real, "old").expect("seed");
        let link = dir.join("link.json");
        std::os::unix::fs::symlink(&real, &link).expect("symlink");

        write_text_file_atomic(link.to_str().unwrap(), "new").expect("save");

        assert!(fs::symlink_metadata(&link).expect("link").file_type().is_symlink());
        assert_eq!(fs::read_to_string(&real).expect("read"), "new");
        assert!(temp_files_in(&dir).is_empty());
        assert!(temp_files_in(&real.parent().unwrap().to_path_buf()).is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn save_text_file_refuses_a_broken_symlink() {
        let dir = temp_fixture_dir("broken-link");
        let link = dir.join("link.json");
        std::os::unix::fs::symlink(dir.join("missing.json"), &link).expect("symlink");

        write_text_file_atomic(link.to_str().unwrap(), "new").expect_err("broken link");

        assert!(fs::symlink_metadata(&link).expect("link").file_type().is_symlink());
    }

    #[test]
    fn save_text_file_refuses_directory_target() {
        let dir = temp_fixture_dir("directory");
        let error = write_text_file_atomic(dir.to_str().unwrap(), "nope").expect_err("dir");

        assert!(error.to_lowercase().contains("directory"));
    }

    #[cfg(unix)]
    #[test]
    fn save_text_file_keeps_target_permissions() {
        use std::os::unix::fs::PermissionsExt;

        let dir = temp_fixture_dir("perms");
        let target = dir.join("driver.json");
        fs::write(&target, "seed").expect("seed");
        let mut permissions = fs::metadata(&target).expect("meta").permissions();
        permissions.set_mode(0o640);
        fs::set_permissions(&target, permissions).expect("chmod");

        write_text_file_atomic(target.to_str().unwrap(), "next").expect("save");

        let mode = fs::metadata(&target).expect("meta").permissions().mode() & 0o777;
        assert_eq!(mode, 0o640);
    }

    #[test]
    fn open_menu_label_maps_modes_and_rejects_free_text() {
        assert_eq!(open_menu_label("memory"), Ok("Open Memory..."));
        assert_eq!(open_menu_label("driver"), Ok("Open Driver..."));
        assert!(open_menu_label("Open Anything...").is_err());
    }

    #[test]
    fn repeaterbook_user_agent_identifies_hambench() {
        let agent = repeaterbook_user_agent();
        assert_eq!(
            agent,
            format!(
                "HamBench/{} (+https://github.com/springfield-ham-radio/ham-radio-ui)",
                env!("CARGO_PKG_VERSION")
            )
        );
        repeaterbook_client().expect("repeaterbook client");
    }
}
