use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::UNIX_EPOCH;

use tauri::{AppHandle, Manager};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioImageBackupEntry {
    file_name: String,
    modified_at_ms: u64,
}

fn backups_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app.path().app_data_dir().map_err(|error| error.to_string())?;
    let dir = root.join("backups");
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

fn validate_backup_file_name(file_name: &str) -> Result<(), String> {
    if file_name.len() > 180
        || !file_name.ends_with(".img")
        || file_name.contains('/')
        || file_name.contains('\\')
        || file_name.contains("..")
        || !file_name
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '_' | '-' | '+'))
    {
        return Err("Invalid backup file name".into());
    }

    Ok(())
}

fn backup_file_path(app: &AppHandle, file_name: &str) -> Result<PathBuf, String> {
    validate_backup_file_name(file_name)?;
    let dir = backups_dir(app)?;
    let path = dir.join(file_name);
    let parent = path.parent().ok_or_else(|| "Invalid backup path".to_string())?;
    let canonical_dir = dir.canonicalize().map_err(|error| error.to_string())?;
    let canonical_parent = parent.canonicalize().map_err(|error| error.to_string())?;

    if canonical_parent != canonical_dir {
        return Err("Invalid backup path".into());
    }

    Ok(path)
}

fn modified_at_ms(path: &Path) -> Result<u64, String> {
    let modified = fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .map_err(|error| error.to_string())?;
    let millis = modified
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();

    u64::try_from(millis).map_err(|_| "Backup timestamp is out of range".to_string())
}

#[tauri::command]
pub fn radio_image_backups_directory(app: AppHandle) -> Result<String, String> {
    backups_dir(&app).map(|path| path.to_string_lossy().to_string())
}

/// Open the backup folder in the system file manager.
///
/// The directory is owned by this app, so this uses the platform open command
/// instead of the opener plugin scope.
#[tauri::command]
pub fn open_radio_image_backups_directory(app: AppHandle) -> Result<(), String> {
    let dir = backups_dir(&app)?;
    open_directory(&dir)
}

fn open_directory(path: &Path) -> Result<(), String> {
    let mut command = if cfg!(target_os = "windows") {
        let mut command = Command::new("explorer");
        command.arg(path);
        command
    } else if cfg!(target_os = "macos") {
        let mut command = Command::new("open");
        command.arg(path);
        command
    } else {
        let mut command = Command::new("xdg-open");
        command.arg(path);
        command
    };

    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| error.to_string())?;

    std::thread::spawn(move || {
        let _ = child.wait();
    });

    Ok(())
}

#[tauri::command]
pub fn list_radio_image_backups(app: AppHandle) -> Result<Vec<RadioImageBackupEntry>, String> {
    let dir = backups_dir(&app)?;
    let mut entries = Vec::new();

    for item in fs::read_dir(&dir).map_err(|error| error.to_string())? {
        let item = item.map_err(|error| error.to_string())?;
        let path = item.path();

        if !path.is_file() {
            continue;
        }

        let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };

        if validate_backup_file_name(file_name).is_err() {
            continue;
        }

        entries.push(RadioImageBackupEntry {
            file_name: file_name.to_string(),
            modified_at_ms: modified_at_ms(&path)?,
        });
    }

    Ok(entries)
}

#[tauri::command]
pub fn save_radio_image_backup(app: AppHandle, file_name: String, contents: Vec<u8>) -> Result<(), String> {
    if contents.is_empty() {
        return Err("The radio image is empty".into());
    }

    let path = backup_file_path(&app, &file_name)?;
    fs::write(path, contents).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn load_radio_image_backup(app: AppHandle, file_name: String) -> Result<Vec<u8>, String> {
    let path = backup_file_path(&app, &file_name)?;
    let bytes = fs::read(path).map_err(|error| error.to_string())?;

    if bytes.is_empty() {
        return Err("The backup image is empty".into());
    }

    Ok(bytes)
}

#[tauri::command]
pub fn delete_radio_image_backups(app: AppHandle, file_names: Vec<String>) -> Result<(), String> {
    for file_name in file_names {
        let path = backup_file_path(&app, &file_name)?;

        if path.exists() {
            fs::remove_file(path).map_err(|error| error.to_string())?;
        }
    }

    Ok(())
}

pub(crate) const BACKUP_INDEX_FILE_NAME: &str = "index.json";

fn read_backup_index_in_dir(dir: &Path) -> Result<Option<String>, String> {
    let path = dir.join(BACKUP_INDEX_FILE_NAME);

    if !path.is_file() {
        return Ok(None);
    }

    fs::read_to_string(path).map(Some).map_err(|error| error.to_string())
}

fn write_backup_index_in_dir(dir: &Path, contents: &str) -> Result<(), String> {
    let path = dir.join(BACKUP_INDEX_FILE_NAME);
    let temp_name = format!(
        ".index-{}-{}.tmp",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|error| error.to_string())?
            .as_nanos()
    );
    let temp_path = dir.join(temp_name);

    fs::write(&temp_path, contents.as_bytes()).map_err(|error| error.to_string())?;

    if let Err(error) = fs::rename(&temp_path, &path) {
        let _ = fs::remove_file(&temp_path);
        return Err(error.to_string());
    }

    Ok(())
}

#[tauri::command]
pub fn read_radio_image_backup_index(app: AppHandle) -> Result<Option<String>, String> {
    read_backup_index_in_dir(&backups_dir(&app)?)
}

#[tauri::command]
pub fn write_radio_image_backup_index(app: AppHandle, contents: String) -> Result<(), String> {
    write_backup_index_in_dir(&backups_dir(&app)?, &contents)
}

#[cfg(test)]
mod tests {
    use super::{
        read_backup_index_in_dir, validate_backup_file_name, write_backup_index_in_dir, BACKUP_INDEX_FILE_NAME,
    };
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_backups_dir(label: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "hambench-backup-{label}-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temp backups dir");
        dir
    }

    #[test]
    fn accepts_timestamped_backup_names() {
        assert!(validate_backup_file_name("Baofeng_UV-5R_20261003-171455_read.img").is_ok());
        assert!(validate_backup_file_name("Baofeng_UV-5R_20261003-171455-2_prewrite.img").is_ok());
    }

    #[test]
    fn rejects_names_that_leave_the_backup_folder() {
        assert!(validate_backup_file_name("../secrets.img").is_err());
        assert!(validate_backup_file_name("nested/file.img").is_err());
        assert!(validate_backup_file_name("notes.txt").is_err());
        assert!(validate_backup_file_name(BACKUP_INDEX_FILE_NAME).is_err());
    }

    #[test]
    fn read_backup_index_returns_none_when_missing() {
        let dir = temp_backups_dir("missing-index");
        assert_eq!(read_backup_index_in_dir(&dir), Ok(None));
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn write_backup_index_round_trips_atomically() {
        let dir = temp_backups_dir("index-round-trip");
        let contents = r#"{"version":1,"backups":{"a.img":{"radioName":"Handheld","guest":true}}}"#;

        write_backup_index_in_dir(&dir, contents).expect("write index");
        assert_eq!(read_backup_index_in_dir(&dir).expect("read index"), Some(contents.to_string()));

        let updated = r#"{"version":1,"backups":{"b.img":{"radioName":"Mobile","savedRadioId":"radio-2"}}}"#;
        write_backup_index_in_dir(&dir, updated).expect("overwrite index");
        assert_eq!(read_backup_index_in_dir(&dir).expect("read overwritten index"), Some(updated.to_string()));

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn listing_logic_skips_index_json() {
        let dir = temp_backups_dir("list-skip-index");
        fs::write(dir.join("Baofeng_UV-5R_20261003-171455_read.img"), b"image").unwrap();
        fs::write(dir.join(BACKUP_INDEX_FILE_NAME), r#"{"version":1}"#).unwrap();

        let mut entries = Vec::new();
        for item in fs::read_dir(&dir).unwrap() {
            let item = item.unwrap();
            let path = item.path();
            if !path.is_file() {
                continue;
            }
            let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
                continue;
            };
            if validate_backup_file_name(file_name).is_ok() {
                entries.push(file_name.to_string());
            }
        }

        assert_eq!(entries, vec!["Baofeng_UV-5R_20261003-171455_read.img".to_string()]);
        let _ = fs::remove_dir_all(dir);
    }
}
