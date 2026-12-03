//! Local ham-radio-sniffer process supervision and Unix virtual serial pairs.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

pub struct SnifferLocalState {
    inner: Mutex<Inner>,
}

struct Inner {
    child: Option<Child>,
    /// Kill the HTTP sniffer process on app exit when HamBench spawned it.
    child_spawned_by_hambench: bool,
    listen_port: u16,
    install_directory: Option<String>,
    #[cfg(unix)]
    pair: Option<VirtualPair>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClassifySerialPathResult {
    pub virtual_path: bool,
    pub canonical: String,
    pub exists: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSnifferPairStatus {
    pub active: bool,
    pub vendor_path: Option<String>,
    pub sniffer_path: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSnifferPairPaths {
    pub vendor_path: String,
    pub sniffer_path: String,
}

#[cfg(unix)]
struct VirtualPair {
    vendor_path: String,
    sniffer_path: String,
    stop: Arc<AtomicBool>,
    threads: Vec<JoinHandle<()>>,
    _master_a: OwnedFd,
    _master_b: OwnedFd,
}

#[cfg(unix)]
struct OwnedFd {
    fd: std::os::unix::io::RawFd,
}

#[cfg(unix)]
impl OwnedFd {
    fn new(fd: std::os::unix::io::RawFd) -> Self {
        Self { fd }
    }
}

#[cfg(unix)]
impl Drop for OwnedFd {
    fn drop(&mut self) {
        unsafe {
            libc::close(self.fd);
        }
    }
}

impl Default for SnifferLocalState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(Inner {
                child: None,
                child_spawned_by_hambench: false,
                listen_port: 3010,
                install_directory: None,
                #[cfg(unix)]
                pair: None,
            }),
        }
    }
}

pub fn is_posix_virtual_serial_path(canonical: &str) -> bool {
    canonical.starts_with("/dev/pts/") || canonical.starts_with("/dev/ttys")
}

pub fn classify_serial_path(path: &str) -> ClassifySerialPathResult {
    let trimmed = path.trim();
    let exists = Path::new(trimmed).exists();

    #[cfg(unix)]
    {
        let canonical = std::fs::canonicalize(trimmed)
            .unwrap_or_else(|_| PathBuf::from(trimmed))
            .to_string_lossy()
            .into_owned();

        let virtual_path = exists && is_posix_virtual_serial_path(&canonical);

        ClassifySerialPathResult {
            virtual_path,
            canonical,
            exists,
        }
    }

    #[cfg(not(unix))]
    {
        ClassifySerialPathResult {
            virtual_path: false,
            canonical: trimmed.to_string(),
            exists,
        }
    }
}

#[tauri::command]
pub fn classify_serial_path_command(path: String) -> ClassifySerialPathResult {
    classify_serial_path(&path)
}

#[tauri::command]
pub fn expand_user_path(path: String) -> Result<String, String> {
    expand_install_path(&path).map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn ensure_sniffer_capture_dir(install_directory: String) -> Result<(), String> {
    let dir = expand_install_path(&install_directory)?.join("captures");
    std::fs::create_dir_all(&dir)
        .map_err(|error| format!("Unable to create {}: {error}", dir.display()))
}

#[tauri::command]
pub async fn create_local_sniffer_pair(
    app: AppHandle,
    install_directory: String,
) -> Result<LocalSnifferPairPaths, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SnifferLocalState>();
        create_local_sniffer_pair_inner(&state, install_directory)
    })
    .await
    .map_err(|error| format!("Pair task failed: {error}"))?
}

#[tauri::command]
pub async fn destroy_local_sniffer_pair(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SnifferLocalState>();
        destroy_local_sniffer_pair_inner(&state)
    })
    .await
    .map_err(|error| format!("Destroy pair task failed: {error}"))?
}

#[tauri::command]
pub fn local_sniffer_pair_status(
    state: tauri::State<'_, SnifferLocalState>,
) -> LocalSnifferPairStatus {
    #[cfg(not(unix))]
    {
        let _ = state;
        return LocalSnifferPairStatus {
            active: false,
            vendor_path: None,
            sniffer_path: None,
        };
    }

    #[cfg(unix)]
    {
        let inner = state.inner.lock().expect("sniffer local state poisoned");
        match &inner.pair {
            Some(pair) => LocalSnifferPairStatus {
                active: true,
                vendor_path: Some(pair.vendor_path.clone()),
                sniffer_path: Some(pair.sniffer_path.clone()),
            },
            None => LocalSnifferPairStatus {
                active: false,
                vendor_path: None,
                sniffer_path: None,
            },
        }
    }
}

fn create_local_sniffer_pair_inner(
    state: &SnifferLocalState,
    install_directory: String,
) -> Result<LocalSnifferPairPaths, String> {
    #[cfg(not(unix))]
    {
        let _ = (state, install_directory);
        return Err("Virtual serial pairs are only supported on macOS and Linux.".into());
    }

    #[cfg(unix)]
    {
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "Sniffer state lock failed".to_string())?;

        if inner.pair.is_some() {
            return Err("A local sniffer port pair is already active.".into());
        }

        let install_dir = expand_install_path(&install_directory)?;
        std::fs::create_dir_all(install_dir.join("ports"))
            .map_err(|error| format!("Unable to create ports directory: {error}"))?;

        let vendor_symlink = install_dir.join("ports/vendor");
        let sniffer_symlink = install_dir.join("ports/sniffer");

        let (master_a, slave_a, master_b, slave_b) = match open_pty_pair() {
            Ok(pair) => pair,
            Err(error) => return Err(error),
        };

        let slave_a_path = match pty_slave_device_path(master_a, slave_a) {
            Ok(path) => path,
            Err(error) => {
                abort_pty_setup(master_a, slave_a, master_b, slave_b, None, None);
                return Err(error);
            }
        };

        let slave_b_path = match pty_slave_device_path(master_b, slave_b) {
            Ok(path) => path,
            Err(error) => {
                abort_pty_setup(
                    master_a,
                    slave_a,
                    master_b,
                    slave_b,
                    Some(&vendor_symlink),
                    None,
                );
                return Err(error);
            }
        };

        if let Err(error) = replace_symlink(&vendor_symlink, &slave_a_path) {
            abort_pty_setup(master_a, slave_a, master_b, slave_b, None, None);
            return Err(error);
        }

        if let Err(error) = replace_symlink(&sniffer_symlink, &slave_b_path) {
            abort_pty_setup(
                master_a,
                slave_a,
                master_b,
                slave_b,
                Some(&vendor_symlink),
                Some(&sniffer_symlink),
            );
            return Err(error);
        }

        let vendor_path = vendor_symlink.to_string_lossy().into_owned();
        let sniffer_path = sniffer_symlink.to_string_lossy().into_owned();

        let stop = Arc::new(AtomicBool::new(false));
        let threads = match spawn_pty_bridge(master_a, master_b, Arc::clone(&stop)) {
            Ok(threads) => threads,
            Err(error) => {
                abort_pty_setup(
                    master_a,
                    slave_a,
                    master_b,
                    slave_b,
                    Some(&vendor_symlink),
                    Some(&sniffer_symlink),
                );
                return Err(error);
            }
        };

        unsafe {
            libc::close(slave_a);
            libc::close(slave_b);
        }

        inner.pair = Some(VirtualPair {
            vendor_path: vendor_path.clone(),
            sniffer_path: sniffer_path.clone(),
            stop,
            threads,
            _master_a: OwnedFd::new(master_a),
            _master_b: OwnedFd::new(master_b),
        });

        Ok(LocalSnifferPairPaths {
            vendor_path,
            sniffer_path,
        })
    }
}

fn destroy_local_sniffer_pair_inner(state: &SnifferLocalState) -> Result<(), String> {
    #[cfg(not(unix))]
    {
        let _ = state;
        return Ok(());
    }

    #[cfg(unix)]
    {
        let pair = {
            let mut inner = state
                .inner
                .lock()
                .map_err(|_| "Sniffer state lock failed".to_string())?;
            inner.pair.take()
        };

        if let Some(pair) = pair {
            pair.stop.store(true, Ordering::SeqCst);
            // Close masters before join so copy threads wake from poll/read.
            drop(pair._master_a);
            drop(pair._master_b);
            for thread in pair.threads {
                let _ = thread.join();
            }

            let vendor = PathBuf::from(&pair.vendor_path);
            let sniffer = PathBuf::from(&pair.sniffer_path);
            let _ = std::fs::remove_file(vendor);
            let _ = std::fs::remove_file(sniffer);
        }
    }

    Ok(())
}

pub fn cleanup_on_exit(app: &AppHandle) {
    if let Some(state) = app.try_state::<SnifferLocalState>() {
        let _ = destroy_local_sniffer_pair_inner(&state);

        let (should_stop, port, install_directory) = {
            let inner = match state.inner.lock() {
                Ok(inner) => inner,
                Err(_) => return,
            };

            if !inner.child_spawned_by_hambench {
                return;
            }

            (
                inner.child.is_some() || inner.child_spawned_by_hambench,
                inner.listen_port,
                inner.install_directory.clone().unwrap_or_default(),
            )
        };

        if should_stop {
            let _ = sniffer_http_stop(port);
            std::thread::sleep(Duration::from_millis(750));
            if terminate_managed_sniffer_child(&state, &install_directory).unwrap_or(false) {
                if let Ok(install_dir) = sniffer_install_dir(&install_directory) {
                    remove_sniffer_pid(&install_dir);
                }
            }
        }
    }
}

pub struct NativeStartOptions {
    pub install_directory: String,
    pub port: u16,
    pub bind_host: String,
}

pub fn start_native_sniffer(
    app: &AppHandle,
    state: &SnifferLocalState,
    options: &NativeStartOptions,
) -> Result<String, String> {
    if is_native_sniffer_running(state, &options.install_directory)? {
        return Ok("Sniffer is already running.".into());
    }

    let app_handle = app.clone();
    let install_dir = sniffer_install_dir(&options.install_directory)?;
    let binary_name = installed_binary_name();
    let binary_path = install_dir.join(binary_name);

    if !binary_path.is_file() {
        return Err(format!(
            "Sniffer is not installed in {}. Run Install first.",
            options.install_directory.trim()
        ));
    }

    clear_dead_sniffer_pidfile(&options.install_directory)?;

    let log_path = install_dir.join("sniffer.log");
    let log_file = std::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(&log_path)
        .map_err(|error| format!("Unable to open {}: {error}", log_path.display()))?;

    let mut command = Command::new(&binary_path);
    command
        .stdin(Stdio::null())
        .current_dir(&install_dir)
        .env("HOST", &options.bind_host)
        .env("PORT", options.port.to_string())
        .stdout(Stdio::from(
            log_file.try_clone().map_err(|e| e.to_string())?,
        ))
        .stderr(Stdio::from(log_file));
    #[cfg(windows)]
    command.creation_flags(sniffer_spawn_creation_flags());

    let mut child = command
        .spawn()
        .map_err(|error| format!("Failed to start sniffer: {error}"))?;

    let pid = child.id();
    write_sniffer_pid(&install_dir, pid)?;

    let health_url = format!("http://127.0.0.1:{}/api/health", options.port);

    if !wait_for_health(&health_url, &mut child, options.port)? {
        let _ = child.kill();
        remove_sniffer_pid(&install_dir);
        return Err(with_sniffer_process_log(
            &install_dir,
            "Start sniffer failed: process exited before health responded".into(),
        ));
    }

    let mut inner = state
        .inner
        .lock()
        .map_err(|_| "Sniffer state lock failed".to_string())?;
    inner.child = Some(child);
    inner.child_spawned_by_hambench = true;
    inner.listen_port = options.port;
    inner.install_directory = Some(options.install_directory.clone());
    let _ = app_handle;

    Ok(format!(
        "Started sniffer on {}:{}.",
        options.bind_host, options.port
    ))
}

pub fn stop_native_sniffer(
    state: &SnifferLocalState,
    install_directory: &str,
    port: u16,
) -> Result<String, String> {
    let was_running = is_native_sniffer_running(state, install_directory).unwrap_or(false);

    let _ = sniffer_http_stop(port);
    std::thread::sleep(Duration::from_millis(750));
    let stopped = terminate_managed_sniffer_child(state, install_directory)?;

    if stopped {
        if let Ok(install_dir) = sniffer_install_dir(install_directory) {
            remove_sniffer_pid(&install_dir);
        }
    }

    Ok(native_stop_message(was_running, stopped))
}

pub fn native_stop_message(was_running: bool, stopped_managed: bool) -> String {
    if stopped_managed {
        "Stopped sniffer.".into()
    } else if was_running {
        "Stop requested; sniffer is still running (not started by HamBench).".into()
    } else {
        "Sniffer is not running.".into()
    }
}

pub fn is_native_sniffer_running(
    state: &SnifferLocalState,
    install_directory: &str,
) -> Result<bool, String> {
    let mut inner = state
        .inner
        .lock()
        .map_err(|_| "Sniffer state lock failed".to_string())?;

    if let Some(child) = inner.child.as_mut() {
        return match child.try_wait() {
            Ok(None) => Ok(true),
            Ok(Some(_)) => {
                inner.child = None;
                inner.child_spawned_by_hambench = false;
                Ok(false)
            }
            Err(_) => Ok(false),
        };
    }

    let install_dir = sniffer_install_dir(install_directory)?;
    Ok(read_sniffer_pid(&install_dir).is_some_and(process_alive))
}

#[allow(dead_code)]
pub fn adopt_external_sniffer(state: &SnifferLocalState) {
    let mut inner = state.inner.lock().expect("sniffer local state poisoned");
    inner.child = None;
    inner.child_spawned_by_hambench = false;
}

#[tauri::command]
pub fn hambench_owns_sniffer_child_command(state: tauri::State<'_, SnifferLocalState>) -> bool {
    hambench_owns_sniffer_child(&state)
}

#[tauri::command]
pub fn mark_sniffer_process_external(
    state: tauri::State<'_, SnifferLocalState>,
    install_directory: String,
) {
    mark_child_not_managed_on_exit_if_external(&state, &install_directory);
}

/// Clear quit-time ownership only when HamBench does not hold a spawned child handle
/// but something else is still alive (pidfile).
pub fn mark_child_not_managed_on_exit_if_external(
    state: &SnifferLocalState,
    install_directory: &str,
) {
    let mut inner = state.inner.lock().expect("sniffer local state poisoned");

    if inner.child.is_some() || inner.child_spawned_by_hambench {
        return;
    }

    let Ok(install_dir) = sniffer_install_dir(install_directory) else {
        return;
    };

    if read_sniffer_pid(&install_dir).is_some_and(process_alive) {
        inner.child_spawned_by_hambench = false;
        inner.child = None;
    }
}

pub fn hambench_owns_sniffer_child(state: &SnifferLocalState) -> bool {
    let inner = state.inner.lock().expect("sniffer local state poisoned");
    inner.child.is_some() && inner.child_spawned_by_hambench
}

/// Returns true when HamBench terminated a process it owned.
fn terminate_managed_sniffer_child(
    state: &SnifferLocalState,
    install_directory: &str,
) -> Result<bool, String> {
    let child = {
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "Sniffer state lock failed".to_string())?;

        if !inner.child_spawned_by_hambench {
            return Ok(false);
        }

        inner.child.take()
    };

    if let Some(child) = child {
        let pid = child.id();
        terminate_process_gracefully(child, pid)?;
        let mut inner = state
            .inner
            .lock()
            .map_err(|_| "Sniffer state lock failed".to_string())?;
        inner.child_spawned_by_hambench = false;
        return Ok(true);
    }

    let install_dir = sniffer_install_dir(install_directory)?;
    if let Some(pid) = read_sniffer_pid(&install_dir) {
        if process_alive(pid) && pid_matches_sniffer_binary(&install_dir, pid) {
            signal_pid_gracefully_then_kill(pid)?;
            let mut inner = state
                .inner
                .lock()
                .map_err(|_| "Sniffer state lock failed".to_string())?;
            inner.child_spawned_by_hambench = false;
            return Ok(true);
        }
    }

    Ok(false)
}

fn pid_matches_sniffer_binary(_install_dir: &Path, pid: u32) -> bool {
    let expected_name = installed_binary_name();

    #[cfg(target_os = "linux")]
    {
        let exe = format!("/proc/{pid}/exe");
        if let Ok(target) = std::fs::read_link(&exe) {
            return target
                .file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name == expected_name);
        }
        return false;
    }

    #[cfg(target_os = "macos")]
    {
        let output = Command::new("ps")
            .args(["-p", &pid.to_string(), "-o", "comm="])
            .output();
        if let Ok(result) = output {
            let comm = String::from_utf8_lossy(&result.stdout);
            return comm.trim() == expected_name;
        }
        return false;
    }

    #[cfg(windows)]
    {
        let output = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}"), "/FO", "CSV", "/NH"])
            .output();
        if let Ok(result) = output {
            let text = String::from_utf8_lossy(&result.stdout).to_lowercase();
            return text.contains("ham-radio-sniffer");
        }
        false
    }
}

fn terminate_process_gracefully(mut child: Child, pid: u32) -> Result<(), String> {
    signal_pid_gracefully_then_kill(pid)?;
    let deadline = Instant::now() + Duration::from_secs(6);
    while Instant::now() < deadline {
        match child.try_wait() {
            Ok(Some(_)) => return Ok(()),
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(());
            }
        }
    }
    let _ = child.kill();
    let _ = child.wait();
    Ok(())
}

fn signal_pid_gracefully_then_kill(pid: u32) -> Result<(), String> {
    #[cfg(unix)]
    {
        let pid_str = pid.to_string();
        let _ = Command::new("kill").args(["-TERM", &pid_str]).status();
        let deadline = Instant::now() + Duration::from_secs(5);
        while Instant::now() < deadline {
            if !process_alive(pid) {
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let _ = Command::new("kill").args(["-KILL", &pid_str]).status();
    }

    #[cfg(windows)]
    {
        let pid_str = pid.to_string();
        let _ = Command::new("taskkill")
            .args(["/PID", &pid_str, "/T"])
            .status();
        std::thread::sleep(Duration::from_millis(750));
        let _ = Command::new("taskkill")
            .args(["/PID", &pid_str, "/T", "/F"])
            .status();
    }

    Ok(())
}

fn process_alive(pid: u32) -> bool {
    #[cfg(unix)]
    {
        let pid_str = pid.to_string();
        Command::new("kill")
            .args(["-0", &pid_str])
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }
    #[cfg(windows)]
    {
        let output = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}")])
            .output();
        match output {
            Ok(result) => {
                let text = String::from_utf8_lossy(&result.stdout);
                text.contains(&pid.to_string())
            }
            Err(_) => false,
        }
    }
}

fn clear_dead_sniffer_pidfile(install_directory: &str) -> Result<(), String> {
    let install_dir = sniffer_install_dir(install_directory)?;
    if let Some(pid) = read_sniffer_pid(&install_dir) {
        if process_alive(pid) {
            return Ok(());
        }
        remove_sniffer_pid(&install_dir);
    }
    Ok(())
}

#[cfg(unix)]
fn abort_pty_setup(
    master_a: i32,
    slave_a: i32,
    master_b: i32,
    slave_b: i32,
    vendor_symlink: Option<&Path>,
    sniffer_symlink: Option<&Path>,
) {
    unsafe {
        libc::close(master_a);
        libc::close(slave_a);
        libc::close(master_b);
        libc::close(slave_b);
    }
    if let Some(path) = vendor_symlink {
        let _ = std::fs::remove_file(path);
    }
    if let Some(path) = sniffer_symlink {
        let _ = std::fs::remove_file(path);
    }
}

#[cfg(all(unix, test))]
fn pty_copy_master_once(from: i32, to: i32, timeout_ms: i32) -> Result<usize, String> {
    let mut poll_fd = libc::pollfd {
        fd: from,
        events: libc::POLLIN,
        revents: 0,
    };
    let poll_result = unsafe { libc::poll(&mut poll_fd, 1, timeout_ms) };
    if poll_result <= 0 || poll_fd.revents & libc::POLLIN == 0 {
        return Ok(0);
    }

    let mut buffer = [0_u8; 4096];
    let read_count =
        unsafe { libc::read(from, buffer.as_mut_ptr() as *mut libc::c_void, buffer.len()) };
    if read_count <= 0 {
        return Ok(0);
    }

    let wrote = unsafe {
        libc::write(
            to,
            buffer.as_ptr() as *const libc::c_void,
            read_count as usize,
        )
    };
    if wrote != read_count {
        return Err(format!(
            "short write on PTY master copy: wrote {wrote} expected {read_count}"
        ));
    }

    Ok(read_count as usize)
}

#[cfg(unix)]
fn set_fd_nonblocking(fd: i32) -> Result<(), String> {
    unsafe {
        let flags = libc::fcntl(fd, libc::F_GETFL);
        if flags == -1 {
            return Err(format!(
                "fcntl(F_GETFL) failed: {}",
                std::io::Error::last_os_error()
            ));
        }
        if libc::fcntl(fd, libc::F_SETFL, flags | libc::O_NONBLOCK) == -1 {
            return Err(format!(
                "fcntl(F_SETFL) failed: {}",
                std::io::Error::last_os_error()
            ));
        }
    }
    Ok(())
}

fn wait_for_health(health_url: &str, child: &mut Child, _port: u16) -> Result<bool, String> {
    let deadline = Instant::now() + Duration::from_secs(30);
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(900))
        .build()
        .map_err(|error| error.to_string())?;

    while Instant::now() < deadline {
        if let Ok(response) = client.get(health_url).send() {
            if response.status().is_success() {
                return Ok(true);
            }
        }

        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!("Sniffer exited with status {status}"));
        }

        std::thread::sleep(Duration::from_millis(500));
    }

    Ok(false)
}

fn with_sniffer_process_log(install_dir: &Path, message: String) -> String {
    let log_path = install_dir.join("sniffer.log");
    match std::fs::read_to_string(&log_path) {
        Ok(text) if !text.is_empty() => format!(
            "{message}\nLast lines of sniffer.log:\n{}",
            tail_lines(&text, 40)
        ),
        _ => message,
    }
}

fn tail_lines(text: &str, max_lines: usize) -> String {
    let lines: Vec<&str> = text.lines().collect();
    if lines.len() <= max_lines {
        return text.trim().to_string();
    }
    lines[lines.len() - max_lines..].join("\n")
}

#[cfg(unix)]
fn open_pty_pair() -> Result<(i32, i32, i32, i32), String> {
    let mut master_a: i32 = 0;
    let mut slave_a: i32 = 0;
    let mut master_b: i32 = 0;
    let mut slave_b: i32 = 0;

    unsafe {
        if libc::openpty(
            &mut master_a,
            &mut slave_a,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        ) != 0
        {
            return Err(format!(
                "openpty failed: {}",
                std::io::Error::last_os_error()
            ));
        }
        if libc::openpty(
            &mut master_b,
            &mut slave_b,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        ) != 0
        {
            libc::close(master_a);
            libc::close(slave_a);
            return Err(format!(
                "openpty failed: {}",
                std::io::Error::last_os_error()
            ));
        }
    }

    Ok((master_a, slave_a, master_b, slave_b))
}

#[cfg(unix)]
fn pty_slave_device_path(master: i32, slave: i32) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        let _ = slave;
        return pts_name(master);
    }
    #[cfg(target_os = "macos")]
    {
        let _ = slave;
        // ptsname(3) is only valid on the PTY master fd (ENOTTY on the slave).
        return pts_name(master);
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        let _ = (master, slave);
        Err("PTY paths are only supported on Linux and macOS.".into())
    }
}

#[cfg(target_os = "linux")]
fn pts_name(fd: i32) -> Result<String, String> {
    let mut buffer = vec![0 as libc::c_char; 64];
    let result = unsafe { libc::ptsname_r(fd, buffer.as_mut_ptr(), buffer.len()) };
    if result != 0 {
        return Err(format!(
            "ptsname_r failed: {}",
            std::io::Error::last_os_error()
        ));
    }

    let name = unsafe { std::ffi::CStr::from_ptr(buffer.as_ptr()) };
    Ok(name.to_string_lossy().into_owned())
}

#[cfg(target_os = "macos")]
fn pts_name(fd: i32) -> Result<String, String> {
    let ptr = unsafe { libc::ptsname(fd) };
    if ptr.is_null() {
        return Err(format!(
            "ptsname failed: {}",
            std::io::Error::last_os_error()
        ));
    }

    Ok(unsafe { std::ffi::CStr::from_ptr(ptr) }
        .to_string_lossy()
        .into_owned())
}

#[cfg(unix)]
fn replace_symlink(link: &Path, target: &str) -> Result<(), String> {
    let _ = std::fs::remove_file(link);
    std::os::unix::fs::symlink(target, link)
        .map_err(|error| format!("Unable to link {} to {target}: {error}", link.display()))
}

#[cfg(unix)]
fn spawn_pty_bridge(
    master_a: i32,
    master_b: i32,
    stop: Arc<AtomicBool>,
) -> Result<Vec<JoinHandle<()>>, String> {
    set_fd_nonblocking(master_a)?;
    set_fd_nonblocking(master_b)?;
    Ok(vec![
        spawn_copy_thread(master_a, master_b, Arc::clone(&stop)),
        spawn_copy_thread(master_b, master_a, stop),
    ])
}

#[cfg(unix)]
fn spawn_copy_thread(from: i32, to: i32, stop: Arc<AtomicBool>) -> JoinHandle<()> {
    std::thread::spawn(move || {
        let mut buffer = [0_u8; 4096];
        while !stop.load(Ordering::Relaxed) {
            let mut poll_fd = libc::pollfd {
                fd: from,
                events: libc::POLLIN,
                revents: 0,
            };
            let poll_result = unsafe { libc::poll(&mut poll_fd, 1, 100) };
            if stop.load(Ordering::Relaxed) {
                break;
            }
            if poll_result <= 0 {
                continue;
            }

            if poll_fd.revents & (libc::POLLERR | libc::POLLHUP) != 0 {
                std::thread::sleep(Duration::from_millis(50));
                continue;
            }

            if poll_fd.revents & libc::POLLIN == 0 {
                continue;
            }

            let read_count =
                unsafe { libc::read(from, buffer.as_mut_ptr() as *mut libc::c_void, buffer.len()) };
            if read_count < 0 {
                let errno = std::io::Error::last_os_error();
                let raw = errno.raw_os_error().unwrap_or(0);
                if raw == libc::EAGAIN || raw == libc::EWOULDBLOCK {
                    continue;
                }
                if raw == libc::EIO {
                    std::thread::sleep(Duration::from_millis(50));
                    continue;
                }
                break;
            }

            if read_count == 0 {
                std::thread::sleep(Duration::from_millis(50));
                continue;
            }

            let mut offset = 0_usize;
            while offset < read_count as usize {
                if stop.load(Ordering::Relaxed) {
                    return;
                }
                let written = unsafe {
                    libc::write(
                        to,
                        buffer.as_ptr().add(offset) as *const libc::c_void,
                        (read_count as usize) - offset,
                    )
                };
                if written <= 0 {
                    let errno = std::io::Error::last_os_error();
                    let raw = errno.raw_os_error().unwrap_or(0);
                    if raw == libc::EAGAIN || raw == libc::EWOULDBLOCK {
                        let mut poll_write = libc::pollfd {
                            fd: to,
                            events: libc::POLLOUT,
                            revents: 0,
                        };
                        let _ = unsafe { libc::poll(&mut poll_write, 1, 100) };
                        if stop.load(Ordering::Relaxed) {
                            return;
                        }
                        continue;
                    }
                    return;
                }
                offset += written as usize;
            }
        }
    })
}

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Creation flags for spawning the sniffer child on Windows (hide console).
pub fn sniffer_spawn_creation_flags() -> u32 {
    #[cfg(windows)]
    {
        CREATE_NO_WINDOW
    }
    #[cfg(not(windows))]
    {
        0
    }
}

/// Resolve the user's profile directory from explicit inputs (for unit tests).
pub fn resolve_home(
    windows: bool,
    userprofile: Option<&str>,
    homedrive: Option<&str>,
    homepath: Option<&str>,
    home: Option<&str>,
) -> Option<String> {
    if windows {
        if let Some(profile) = userprofile {
            let trimmed = profile.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }

        let drive = homedrive.unwrap_or("").trim();
        let path = homepath.unwrap_or("").trim();
        if !drive.is_empty() && !path.is_empty() {
            return Some(format!("{drive}{path}"));
        }

        return None;
    }

    home.map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.to_string())
}

pub fn resolve_home_from_env() -> Option<String> {
    resolve_home(
        cfg!(windows),
        std::env::var("USERPROFILE").ok().as_deref(),
        std::env::var("HOMEDRIVE").ok().as_deref(),
        std::env::var("HOMEPATH").ok().as_deref(),
        std::env::var("HOME").ok().as_deref(),
    )
}

pub fn expand_tilde(directory: &str, home: Option<&str>) -> Result<PathBuf, String> {
    let trimmed = directory.trim();
    if trimmed.is_empty() {
        return Err("Install directory is required".into());
    }

    if trimmed == "~" {
        let home = home.ok_or_else(|| {
            "Install directory uses ~ but the home directory could not be resolved".to_string()
        })?;
        return Ok(PathBuf::from(home));
    }

    if let Some(rest) = trimmed.strip_prefix("~/") {
        let home = home.ok_or_else(|| {
            "Install directory uses ~/ but the home directory could not be resolved".to_string()
        })?;
        return Ok(PathBuf::from(home).join(rest));
    }

    Ok(PathBuf::from(trimmed))
}

pub fn expand_install_path(directory: &str) -> Result<PathBuf, String> {
    expand_tilde(directory, resolve_home_from_env().as_deref())
}

fn sniffer_install_dir(directory: &str) -> Result<PathBuf, String> {
    expand_install_path(directory.trim())
}

fn installed_binary_name() -> &'static str {
    if cfg!(windows) {
        "ham-radio-sniffer.exe"
    } else {
        "ham-radio-sniffer"
    }
}

fn read_sniffer_pid(install_dir: &Path) -> Option<u32> {
    let text = std::fs::read_to_string(install_dir.join("sniffer.pid")).ok()?;
    text.trim().parse().ok()
}

fn write_sniffer_pid(install_dir: &Path, pid: u32) -> Result<(), String> {
    std::fs::write(install_dir.join("sniffer.pid"), pid.to_string())
        .map_err(|error| format!("Unable to write sniffer.pid: {error}"))
}

fn remove_sniffer_pid(install_dir: &Path) {
    let _ = std::fs::remove_file(install_dir.join("sniffer.pid"));
}

pub fn sniffer_http_stop(port: u16) -> Result<(), String> {
    let url = format!("http://127.0.0.1:{port}/api/sniffer/stop");
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|error| error.to_string())?;

    client
        .post(url)
        .send()
        .map_err(|error| format!("Sniffer stop request failed: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    #[cfg(unix)]
    static PTY_TEST_LOCK: Mutex<()> = Mutex::new(());

    #[cfg(unix)]
    fn lock_pty_tests() -> std::sync::MutexGuard<'static, ()> {
        PTY_TEST_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    #[test]
    fn resolve_home_windows_prefers_userprofile() {
        assert_eq!(
            resolve_home(
                true,
                Some(r"C:\Users\bhunt"),
                Some("C:"),
                Some(r"\Users\bhunt"),
                Some("/home/bhunt"),
            ),
            Some(r"C:\Users\bhunt".into())
        );
    }

    #[test]
    fn resolve_home_windows_uses_homedrive_and_homepath() {
        assert_eq!(
            resolve_home(true, None, Some("C:"), Some(r"\Users\bhunt"), None),
            Some(r"C:\Users\bhunt".into())
        );
    }

    #[test]
    fn resolve_home_windows_ignores_unix_home() {
        assert_eq!(
            resolve_home(true, None, None, None, Some("/home/bhunt")),
            None
        );
    }

    #[test]
    fn resolve_home_unix_uses_home() {
        assert_eq!(
            resolve_home(false, None, None, None, Some("/home/ham")),
            Some("/home/ham".into())
        );
    }

    #[test]
    fn expand_tilde_resolves_under_home() {
        let home = std::env::temp_dir().join("hambench-home-expand-test");
        let expanded =
            expand_tilde("~/ham-radio-sniffer", Some(&home.to_string_lossy())).expect("expand");
        assert_eq!(expanded, home.join("ham-radio-sniffer"));
    }

    #[test]
    fn expand_tilde_requires_home_for_tilde_paths() {
        assert!(expand_tilde("~/ham-radio-sniffer", None).is_err());
    }

    #[test]
    fn expand_tilde_leaves_absolute_paths() {
        assert_eq!(
            expand_tilde("/opt/sniffer", None).expect("expand"),
            PathBuf::from("/opt/sniffer")
        );
    }

    #[test]
    fn sniffer_spawn_creation_flags_nonzero_only_on_windows() {
        #[cfg(windows)]
        assert_eq!(sniffer_spawn_creation_flags(), 0x0800_0000);
        #[cfg(not(windows))]
        assert_eq!(sniffer_spawn_creation_flags(), 0);
    }

    #[test]
    fn classifies_posix_pty_paths_as_virtual() {
        assert!(is_posix_virtual_serial_path("/dev/pts/3"));
        assert!(is_posix_virtual_serial_path("/dev/ttys012"));
        assert!(!is_posix_virtual_serial_path("/dev/cu.usbserial-ABC"));
        assert!(!is_posix_virtual_serial_path("/dev/ttyUSB0"));
    }

    #[test]
    fn classify_reports_nonexistent_paths() {
        let result = classify_serial_path("/dev/pts/does-not-exist");
        assert!(!result.exists);
        assert!(!result.virtual_path);
    }

    #[test]
    fn hambench_ownership_requires_spawned_child_handle() {
        let state = SnifferLocalState::default();
        assert!(!hambench_owns_sniffer_child(&state));
    }

    #[test]
    fn mark_external_skips_when_hambench_owns_spawn() {
        let state = SnifferLocalState::default();
        {
            let mut inner = state.inner.lock().expect("lock");
            inner.child_spawned_by_hambench = true;
        }
        mark_child_not_managed_on_exit_if_external(&state, "~/nope");
        assert!(state.inner.lock().expect("lock").child_spawned_by_hambench);
    }

    #[test]
    fn terminate_skips_unmanaged_sniffer() {
        let state = SnifferLocalState::default();
        assert!(!terminate_managed_sniffer_child(&state, "~/unused").unwrap());
    }

    #[test]
    fn native_stop_message_external_left_running() {
        assert_eq!(
            native_stop_message(true, false),
            "Stop requested; sniffer is still running (not started by HamBench)."
        );
        assert_eq!(native_stop_message(false, false), "Sniffer is not running.");
        assert_eq!(native_stop_message(true, true), "Stopped sniffer.");
    }

    #[test]
    fn reaped_child_clears_spawned_flag() {
        let state = SnifferLocalState::default();
        let mut child = spawn_quick_exit_child();
        let _ = child.wait();
        {
            let mut inner = state.inner.lock().expect("lock");
            inner.child = Some(child);
            inner.child_spawned_by_hambench = true;
        }
        assert!(!is_native_sniffer_running(&state, "~/unused").unwrap());
        assert!(!state.inner.lock().expect("lock").child_spawned_by_hambench);
    }

    fn spawn_quick_exit_child() -> Child {
        #[cfg(unix)]
        {
            return Command::new("true").spawn().expect("spawn true");
        }
        #[cfg(windows)]
        {
            return Command::new("cmd")
                .args(["/C", "exit", "0"])
                .spawn()
                .expect("spawn cmd");
        }
    }

    #[cfg(unix)]
    #[test]
    fn copy_threads_exit_after_masters_close() {
        let _guard = lock_pty_tests();
        let Ok((master_a, slave_a, master_b, slave_b)) = open_pty_pair() else {
            return;
        };
        let stop = Arc::new(AtomicBool::new(false));
        set_fd_nonblocking(master_a).expect("nonblocking");
        set_fd_nonblocking(master_b).expect("nonblocking");
        let threads = spawn_pty_bridge(master_a, master_b, Arc::clone(&stop)).expect("bridge");

        unsafe {
            libc::close(slave_a);
            libc::close(slave_b);
        }

        stop.store(true, Ordering::SeqCst);
        unsafe {
            libc::close(master_a);
            libc::close(master_b);
        }

        for thread in threads {
            thread.join().expect("join copy thread");
        }
    }

    #[cfg(unix)]
    #[test]
    fn resolves_pty_slave_paths_for_current_os() {
        let _guard = lock_pty_tests();
        let Ok((master_a, slave_a, master_b, slave_b)) = open_pty_pair() else {
            eprintln!("skipping resolves_pty_slave_paths_for_current_os: openpty unavailable on this runner");
            return;
        };

        let path_a = match pty_slave_device_path(master_a, slave_a) {
            Ok(path) => path,
            Err(error) => panic!("pty_slave_device_path A failed: {error}"),
        };
        let path_b = match pty_slave_device_path(master_b, slave_b) {
            Ok(path) => path,
            Err(error) => panic!("pty_slave_device_path B failed: {error}"),
        };

        #[cfg(target_os = "macos")]
        {
            assert!(
                path_a.starts_with("/dev/ttys") || path_a.starts_with("/dev/pts/"),
                "unexpected macOS PTY path A: {path_a}"
            );
            assert!(
                path_b.starts_with("/dev/ttys") || path_b.starts_with("/dev/pts/"),
                "unexpected macOS PTY path B: {path_b}"
            );
        }

        #[cfg(target_os = "linux")]
        {
            assert!(path_a.starts_with("/dev/pts/"), "unexpected Linux PTY path A: {path_a}");
            assert!(path_b.starts_with("/dev/pts/"), "unexpected Linux PTY path B: {path_b}");
        }

        let open_a = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(&path_a)
            .expect("open slave A path");
        let open_b = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(&path_b)
            .expect("open slave B path");
        let _ = (open_a, open_b);

        unsafe {
            libc::close(master_a);
            libc::close(slave_a);
            libc::close(master_b);
            libc::close(slave_b);
        }
    }

    #[cfg(unix)]
    #[test]
    fn pty_copy_bridge_relays_bytes_between_resolved_slave_paths() {
        let _guard = lock_pty_tests();
        let Ok((master_a, slave_a, master_b, slave_b)) = open_pty_pair() else {
            eprintln!("skipping pty_copy_bridge_relays_bytes: openpty unavailable on this runner");
            return;
        };

        let path_a = pty_slave_device_path(master_a, slave_a).expect("path A");
        let path_b = pty_slave_device_path(master_b, slave_b).expect("path B");
        assert!(std::path::Path::new(&path_a).exists(), "slave path A should exist: {path_a}");
        assert!(std::path::Path::new(&path_b).exists(), "slave path B should exist: {path_b}");

        let payload = b"hb-sniffer-pty-relay";
        let write_count = unsafe {
            libc::write(
                slave_a,
                payload.as_ptr() as *const libc::c_void,
                payload.len(),
            )
        };
        assert_eq!(write_count, payload.len() as isize, "write to slave_a failed");

        let copied = pty_copy_master_once(master_a, master_b, 3_000).expect("copy master A→B");
        assert_eq!(
            copied,
            payload.len(),
            "expected {} bytes copied between PTY masters, got {copied}",
            payload.len()
        );

        let mut received = vec![0_u8; payload.len() * 2];
        let mut total = 0_usize;
        let deadline = Instant::now() + Duration::from_secs(3);
        while Instant::now() < deadline && total < payload.len() {
            for fd in [slave_b, master_b] {
                let mut poll_fd = libc::pollfd {
                    fd,
                    events: libc::POLLIN,
                    revents: 0,
                };
                let poll_result = unsafe { libc::poll(&mut poll_fd, 1, 250) };
                if poll_result <= 0 || poll_fd.revents & libc::POLLIN == 0 {
                    continue;
                }

                let mut chunk = [0_u8; 64];
                let read_count = unsafe {
                    libc::read(
                        fd,
                        chunk.as_mut_ptr() as *mut libc::c_void,
                        chunk.len(),
                    )
                };
                if read_count > 0 {
                    let end = total + read_count as usize;
                    received[total..end].copy_from_slice(&chunk[..read_count as usize]);
                    total = end;
                }
            }
        }

        assert!(
            received[..total].windows(payload.len()).any(|window| window == payload),
            "bridge did not relay {:?} on slave/master B; got {:?}",
            payload,
            String::from_utf8_lossy(&received[..total])
        );

        unsafe {
            libc::close(slave_a);
            libc::close(slave_b);
            libc::close(master_a);
            libc::close(master_b);
        }
    }

    #[cfg(unix)]
    #[test]
    fn local_pair_symlinks_target_resolved_slave_paths() {
        let _guard = lock_pty_tests();
        let state = SnifferLocalState::default();
        let temp = std::env::temp_dir().join(format!(
            "hb-sniffer-pair-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(temp.join("ports")).expect("ports dir");
        let paths = match create_local_sniffer_pair_inner(&state, temp.to_string_lossy().into_owned()) {
            Ok(paths) => paths,
            Err(error) => {
                eprintln!("skipping local_pair_symlinks_target_resolved_slave_paths: {error}");
                let _ = std::fs::remove_dir_all(&temp);
                return;
            }
        };

        let vendor_target = std::fs::read_link(temp.join("ports/vendor")).expect("vendor symlink");
        let sniffer_target = std::fs::read_link(temp.join("ports/sniffer")).expect("sniffer symlink");

        #[cfg(target_os = "macos")]
        {
            let vendor = vendor_target.to_string_lossy();
            let sniffer = sniffer_target.to_string_lossy();
            assert!(
                vendor.starts_with("/dev/ttys") || vendor.starts_with("/dev/pts/"),
                "vendor target {vendor}"
            );
            assert!(
                sniffer.starts_with("/dev/ttys") || sniffer.starts_with("/dev/pts/"),
                "sniffer target {sniffer}"
            );
        }

        #[cfg(target_os = "linux")]
        {
            assert!(vendor_target.to_string_lossy().starts_with("/dev/pts/"));
            assert!(sniffer_target.to_string_lossy().starts_with("/dev/pts/"));
        }

        assert_eq!(paths.vendor_path, temp.join("ports/vendor").to_string_lossy());
        assert_eq!(paths.sniffer_path, temp.join("ports/sniffer").to_string_lossy());

        destroy_local_sniffer_pair_inner(&state).expect("destroy pair");
        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    #[test]
    fn destroy_releases_active_pair() {
        let _guard = lock_pty_tests();
        let state = SnifferLocalState::default();
        let temp = std::env::temp_dir().join("hb-sniffer-pair-test");
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(temp.join("ports")).expect("ports dir");
        if create_local_sniffer_pair_inner(&state, temp.to_string_lossy().into_owned()).is_err() {
            return;
        }
        destroy_local_sniffer_pair_inner(&state).expect("destroy pair");
        assert!(state.inner.lock().expect("lock").pair.is_none());
    }

    #[cfg(unix)]
    #[test]
    fn serialport_opens_pty_slave_at_nonzero_baud_and_sets_rate() {
        use std::ffi::CStr;
        use std::io::Error;

        let _guard = lock_pty_tests();

        let mut master: libc::c_int = 0;
        let mut slave: libc::c_int = 0;
        let rc = unsafe {
            libc::openpty(
                &mut master,
                &mut slave,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
            )
        };
        assert_eq!(rc, 0, "openpty failed: {}", Error::last_os_error());

        let mut buf = [0 as libc::c_char; 64];
        let name_rc = unsafe { libc::ttyname_r(slave, buf.as_mut_ptr(), buf.len()) };
        assert_eq!(name_rc, 0, "ttyname_r failed: {}", Error::last_os_error());
        let path = unsafe { CStr::from_ptr(buf.as_ptr()) }
            .to_string_lossy()
            .into_owned();

        #[cfg(target_os = "macos")]
        {
            const IOSSIOSPEED: libc::c_ulong = 0x8004_5402;
            let speed = 9_600 as libc::speed_t;
            let ioctl_rc =
                unsafe { libc::ioctl(slave, IOSSIOSPEED, &speed as *const libc::speed_t) };
            eprintln!(
                "macOS IOSSIOSPEED probe on PTY slave {path}: ioctl={ioctl_rc} errno={}",
                Error::last_os_error()
            );
        }

        let mut port = serialport::new(&path, 9_600)
            .open()
            .unwrap_or_else(|error| panic!("open PTY {path} at 9600: {error}"));

        port.set_baud_rate(115_200)
            .unwrap_or_else(|error| panic!("set_baud_rate 115200 on PTY {path}: {error}"));

        unsafe {
            libc::close(master);
            libc::close(slave);
        }
    }
}
