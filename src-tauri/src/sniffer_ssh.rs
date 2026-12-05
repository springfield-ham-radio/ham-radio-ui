//! Optional assist for installing and running ham-radio-sniffer locally or over SSH.
//!
//! SSH auth is key/agent only (`BatchMode=yes`). Password prompts are not supported.
//! The app copies a bundled binary. The sniffer does not need Node.js.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use tauri::{AppHandle, Manager};
#[cfg(windows)]
use std::os::windows::process::CommandExt;

use crate::sniffer_local::{NativeStartOptions, SnifferLocalState};

const SNIFFER_RESOURCE_RELATIVE: &str = "resources/ham-radio-sniffer";
const BUNDLED_VERSION_FILE: &str = "version";

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteSnifferConfig {
    #[serde(default)]
    pub ssh_enabled: bool,
    pub ssh_host: String,
    #[serde(default = "default_ssh_port")]
    pub ssh_port: u16,
    pub remote_directory: String,
    pub remote_start_command: String,
    pub port: u16,
    #[serde(default = "default_bind_host")]
    pub bind_host: String,
}

fn default_bind_host() -> String {
    "0.0.0.0".into()
}

fn default_ssh_port() -> u16 {
    22
}

const REMOTE_STOP_TIMEOUT_TENTHS: u32 = 50;
const REMOTE_PID_STOP_TIMEOUT_SECS: u32 = REMOTE_STOP_TIMEOUT_TENTHS / 10;
/// Maximum remote capture JSON size HamBench will read over SSH (50 MiB).
pub(crate) const MAX_REMOTE_CAPTURE_BYTES: usize = 50 * 1024 * 1024;
const MAX_CAPTURE_FILE_NAME_LEN: usize = 255;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteSnifferCheckResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub node_version: Option<String>,
    pub yarn_available: bool,
    pub directory_writable: bool,
    /// The installed `ham-radio-sniffer` binary is present.
    ///
    /// Kept alongside `build_present` so the existing install badge treats a
    /// copied binary as a finished install.
    pub sources_present: bool,
    /// The installed binary is present and executable.
    pub build_present: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub installed_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expected_version: Option<String>,
    /// True when a version check is not applicable, or installed matches bundled.
    pub version_match: bool,
    pub messages: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteSnifferStatus {
    pub running: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteSnifferCommandResult {
    pub ok: bool,
    pub message: String,
}

fn quote_remote_shell_arg(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

fn escape_double_quoted(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('$', "\\$")
        .replace('`', "\\`")
}

/// RHS for `DIR=<expr>` on the remote host.
///
/// Leading `~` must become `"$HOME"` / `"$HOME/…"` because a single-quoted
/// `~/path` does not expand and creates a literal `~` directory
/// (e.g. `/home/user/~/path`).
fn remote_directory_assignment_rhs(remote_directory: &str) -> String {
    let trimmed = remote_directory.trim();

    if trimmed == "~" {
        return "\"$HOME\"".to_string();
    }

    if let Some(rest) = trimmed.strip_prefix("~/") {
        return format!("\"$HOME/{}\"", escape_double_quoted(rest));
    }

    quote_remote_shell_arg(trimmed)
}

fn validate_config(config: &RemoteSnifferConfig) -> Result<(), String> {
    if config.ssh_enabled {
        if config.ssh_host.trim().is_empty() {
            return Err("SSH host is required when Control over SSH is enabled".into());
        }

        if config.ssh_port == 0 {
            return Err("SSH port must be between 1 and 65535".into());
        }
    }

    if config.remote_directory.trim().is_empty() {
        return Err("Install directory is required".into());
    }

    if config.remote_start_command.trim().is_empty() {
        return Err("Start command is required".into());
    }

    if config.port == 0 {
        return Err("Listen port must be greater than 0".into());
    }

    Ok(())
}

fn bind_host(config: &RemoteSnifferConfig) -> &str {
    let trimmed = config.bind_host.trim();
    if trimmed.is_empty() {
        "0.0.0.0"
    } else {
        trimmed
    }
}

pub(crate) fn ssh_base_args(config: &RemoteSnifferConfig) -> Vec<String> {
    vec![
        "-p".into(),
        config.ssh_port.to_string(),
        "-o".into(),
        "BatchMode=yes".into(),
        "-o".into(),
        "StrictHostKeyChecking=accept-new".into(),
        "-o".into(),
        "ConnectTimeout=15".into(),
        config.ssh_host.trim().to_string(),
    ]
}

fn run_command(program: &str, args: &[String]) -> Result<Output, String> {
    Command::new(program)
        .args(args)
        .output()
        .map_err(|error| format!("Failed to run {program}: {error}"))
}

fn output_stderr_or_stdout(output: &Output) -> String {
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    match (stdout.is_empty(), stderr.is_empty()) {
        (true, true) => String::new(),
        (false, true) => stdout,
        (true, false) => stderr,
        (false, false) => format!("{stderr}\n{stdout}"),
    }
}

pub(crate) fn scp_upload_args(
    config: &RemoteSnifferConfig,
    source: &str,
    remote_target: &str,
) -> Vec<String> {
    vec![
        "-P".into(),
        config.ssh_port.to_string(),
        "-o".into(),
        "BatchMode=yes".into(),
        "-o".into(),
        "StrictHostKeyChecking=accept-new".into(),
        source.into(),
        remote_target.into(),
    ]
}

fn run_ssh(config: &RemoteSnifferConfig, remote_command: &str) -> Result<Output, String> {
    let mut args = ssh_base_args(config);
    args.push(remote_command.to_string());
    run_command("ssh", &args)
}

fn run_host_command(config: &RemoteSnifferConfig, command: &str) -> Result<Output, String> {
    if config.ssh_enabled {
        run_ssh(config, command)
    } else {
        Err("Shell host commands are not used for local sniffer management".into())
    }
}

pub(crate) fn local_host_uses_shell() -> bool {
    false
}

fn require_success(label: &str, output: Output) -> Result<String, String> {
    if output.status.success() {
        return Ok(String::from_utf8_lossy(&output.stdout).trim().to_string());
    }

    let detail = output_stderr_or_stdout(&output);
    if detail.is_empty() {
        Err(format!("{label} failed"))
    } else {
        Err(format!("{label} failed: {detail}"))
    }
}

fn suggested_sniffer_url(config: &RemoteSnifferConfig) -> String {
    if config.ssh_enabled {
        let host = config.ssh_host.trim();
        let hostname = host.rsplit_once('@').map(|(_, rest)| rest).unwrap_or(host);
        if !hostname.is_empty() {
            return format!("http://{hostname}:{}", config.port);
        }
    }

    let host = if bind_host(config) == "0.0.0.0" {
        "127.0.0.1"
    } else {
        bind_host(config)
    };
    format!("http://{host}:{}", config.port)
}

fn installed_binary_name(ssh_enabled: bool) -> &'static str {
    if ssh_enabled || !cfg!(windows) {
        "ham-radio-sniffer"
    } else {
        "ham-radio-sniffer.exe"
    }
}

/// Shared bash helpers for remote sniffer start/stop (Linux `/proc`, `fuser`).
fn remote_sniffer_bash_helpers() -> &'static str {
    r#"port_listener_pids() {
  local pid
  command -v fuser >/dev/null 2>&1 && {
    for pid in $(fuser -n tcp "$PORT" 2>/dev/null); do
      case "$pid" in
        [0-9]*) echo "$pid" ;;
      esac
    done
    fuser "${PORT}/tcp" 2>&1 | sed -n 's/.*: *//p' | tr ' ' '\n' | grep -E '^[0-9]+$' || true
  }
  if command -v ss >/dev/null 2>&1; then
    ss -H -ltnp "( sport = :$PORT )" 2>/dev/null | grep -oE 'pid=[0-9]+' | cut -d= -f2 || true
  fi
}
install_dir_resolved() {
  readlink -f "$DIR" 2>/dev/null || (cd "$DIR" && pwd -P)
}
pid_managed_by_sniffer_dir() {
  local pid="$1" dir exe cwd pwd_line
  dir=$(install_dir_resolved)
  [ -n "$dir" ] || return 1
  exe=$(readlink -f "/proc/$pid/exe" 2>/dev/null || true)
  case "$exe" in
    "$dir"/*) return 0 ;;
  esac
  cwd=$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)
  case "$cwd" in
    "$dir"|"$dir"/*) return 0 ;;
  esac
  pwd_line=$(tr '\0' '\n' < "/proc/$pid/environ" 2>/dev/null | grep '^PWD=' | head -n 1 || true)
  if [ "$pwd_line" = "PWD=$dir" ]; then
    return 0
  fi
  if [ "${pwd_line#PWD=$dir/}" != "$pwd_line" ]; then
    return 0
  fi
  return 1
}
cleanup_sniffer_port_listeners() {
  local pid has_foreign=0 has_managed=0 prior="$STOP_RESULT"
  for pid in $(port_listener_pids); do
    case "$pid" in
      ''|0|0*|*[!0-9]*) continue ;;
    esac
    if pid_managed_by_sniffer_dir "$pid"; then
      has_managed=1
    else
      has_foreign=1
    fi
  done
  if [ "$has_foreign" = 1 ]; then
    STOP_RESULT=port-busy
    return 0
  fi
  if [ "$has_managed" != 1 ]; then
    return 0
  fi
  for pid in $(port_listener_pids); do
    pid_managed_by_sniffer_dir "$pid" && kill -TERM "$pid" 2>/dev/null || true
  done
  sleep 0.5
  has_managed=0
  for pid in $(port_listener_pids); do
    if pid_managed_by_sniffer_dir "$pid"; then
      has_managed=1
      kill -KILL "$pid" 2>/dev/null || true
    fi
  done
  sleep 0.1
  if fuser "${PORT}/tcp" >/dev/null 2>&1; then
    for pid in $(port_listener_pids); do
      if ! pid_managed_by_sniffer_dir "$pid"; then
        STOP_RESULT=port-busy
        return 0
      fi
    done
    STOP_RESULT=forced-port
    return 0
  fi
  if [ "$has_managed" = 1 ]; then
    STOP_RESULT=forced-port
  elif [ "$prior" = "forced" ]; then
    STOP_RESULT=forced
  fi
}
"#
}

/// Stop a managed sniffer: HTTP bridge stop, SIGTERM poll, SIGKILL, then install-dir port cleanup.
///
/// Sets `STOP_RESULT` to `graceful`, `forced`, `forced-port`, `port-busy`, or `not-running`.
/// Prints `STOP=…` when `print_stop` is true.
#[cfg(test)]
pub(crate) fn remote_sniffer_port_cleanup_probe_script() -> String {
    format!(
        "{}\nSTOP_RESULT=not-running\ncleanup_sniffer_port_listeners\nprintf 'STOP=%s\\n' \"$STOP_RESULT\"\n",
        remote_sniffer_bash_helpers()
    )
}

fn remote_sniffer_shutdown_shell(timeout_tenths: u32, print_stop: bool) -> String {
    let helpers = remote_sniffer_bash_helpers();
    let stop_printf = if print_stop {
        r#"printf 'STOP=%s\n' "$STOP_RESULT""#
    } else {
        ""
    };

    format!(
        r#"{helpers}
STOP_RESULT=not-running
if command -v curl >/dev/null 2>&1; then
  curl -fsS -X POST --max-time 5 \
    "http://127.0.0.1:${{PORT}}/api/sniffer/stop" >/dev/null 2>&1 || true
fi
if test -f "$DIR/sniffer.pid"; then
  OLD_PID=$(cat "$DIR/sniffer.pid" 2>/dev/null || true)
  case "$OLD_PID" in
    ''|0|0*|*[!0-9]*) OLD_PID= ;;
  esac
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    kill -TERM "$OLD_PID" 2>/dev/null || true
    i=0
    while [ "$i" -lt {timeout_tenths} ]; do
      if ! kill -0 "$OLD_PID" 2>/dev/null; then
        STOP_RESULT=graceful
        break
      fi
      i=$((i + 1))
      sleep 0.1
    done
    if [ "$STOP_RESULT" != "graceful" ] && kill -0 "$OLD_PID" 2>/dev/null; then
      kill -KILL "$OLD_PID" 2>/dev/null || true
      STOP_RESULT=forced
      if fuser "${{PORT}}/tcp" >/dev/null 2>&1; then
        cleanup_sniffer_port_listeners
      fi
    fi
  fi
  rm -f "$DIR/sniffer.pid"
fi
if fuser "${{PORT}}/tcp" >/dev/null 2>&1; then
  cleanup_sniffer_port_listeners
fi
{stop_printf}"#
    )
}

fn remote_launch_command(start_command: &str, binary_name: &str) -> String {
    // Saved preferences may still say `yarn start` from the Node sniffer.
    // HOST and PORT are exported by the start script, and the binary reads them.
    match start_command {
        "yarn start"
        | "./ham-radio-sniffer"
        | "ham-radio-sniffer"
        | "./ham-radio-sniffer.exe"
        | "ham-radio-sniffer.exe" => format!("\"$DIR/{binary_name}\""),
        other => other.to_string(),
    }
}

fn remote_start_script(config: &RemoteSnifferConfig) -> String {
    let directory_rhs = remote_directory_assignment_rhs(config.remote_directory.trim());
    let binary_name = installed_binary_name(config.ssh_enabled);
    let start_command = remote_launch_command(config.remote_start_command.trim(), binary_name);
    let port = config.port;
    let host = bind_host(config);
    let shutdown_before_start = remote_sniffer_shutdown_shell(REMOTE_STOP_TIMEOUT_TENTHS, false);
    format!(
        "bash -lc {}",
        quote_remote_shell_arg(&format!(
            r#"set -euo pipefail
DIR={directory_rhs}
echo "Starting sniffer in $DIR on {host}:{port}"
cd "$DIR"
export HOST={host} PORT={port}
export SNIFFER_HEALTH_URL=http://127.0.0.1:{port}/api/health
{shutdown_before_start}
if [ "$STOP_RESULT" = "port-busy" ]; then
  echo "Another process holds port $PORT." >&2
  exit 1
fi
sleep 0.4
: >"$DIR/sniffer.log"
nohup {start_command} >>"$DIR/sniffer.log" 2>&1 &
SNIFFER_PID=$!
disown "$SNIFFER_PID" >/dev/null 2>&1 || true
echo "$SNIFFER_PID" > "$DIR/sniffer.pid"
echo "Spawned pid $SNIFFER_PID"
health_ok() {{
  if command -v curl >/dev/null 2>&1; then
    curl -fsS --max-time 1 "$SNIFFER_HEALTH_URL" >/dev/null 2>&1 || return 1
    return 0
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 -c 'import os,sys,urllib.request
try:
    urllib.request.urlopen(os.environ["SNIFFER_HEALTH_URL"], timeout=1)
except Exception:
    sys.exit(1)' || return 1
    return 0
  fi
  echo "Neither curl nor python3 is available to check $SNIFFER_HEALTH_URL"
  return 1
}}
i=0
while [ "$i" -lt 60 ]; do
  if health_ok; then
    echo "Sniffer is ready on $SNIFFER_HEALTH_URL"
    exit 0
  fi
  if ! kill -0 "$SNIFFER_PID" 2>/dev/null; then
    echo "Sniffer process $SNIFFER_PID exited before $SNIFFER_HEALTH_URL responded."
    if test -f "$DIR/sniffer.log"; then
      echo "Last lines of sniffer.log:"
      tail -n 40 "$DIR/sniffer.log" || true
    fi
    exit 1
  fi
  i=$((i + 1))
  sleep 0.5
done
echo "Sniffer did not become ready on $SNIFFER_HEALTH_URL within 30s."
if test -f "$DIR/sniffer.log"; then
  echo "Last lines of sniffer.log:"
  tail -n 40 "$DIR/sniffer.log" || true
fi
exit 1"#
        ))
    )
}

fn remote_stop_script_body(config: &RemoteSnifferConfig, timeout_tenths: u32) -> String {
    let directory_rhs = remote_directory_assignment_rhs(config.remote_directory.trim());
    let port = config.port;
    let shutdown = remote_sniffer_shutdown_shell(timeout_tenths, true);
    format!(
        r#"set +e
DIR={directory_rhs}
cd "$DIR" || exit 1
export PORT={port}
{shutdown}"#
    )
}

fn remote_stop_script_with_timeout(
    config: &RemoteSnifferConfig,
    timeout_tenths: u32,
) -> String {
    format!(
        "bash -lc {}",
        quote_remote_shell_arg(&remote_stop_script_body(config, timeout_tenths))
    )
}

fn remote_stop_script(config: &RemoteSnifferConfig) -> String {
    remote_stop_script_with_timeout(config, REMOTE_STOP_TIMEOUT_TENTHS)
}

pub(crate) fn parse_remote_stop_outcome(stdout: &str) -> Option<&str> {
    stdout
        .lines()
        .find_map(|line| line.strip_prefix("STOP="))
        .map(str::trim)
}

pub(crate) fn remote_stop_message_from_stdout(was_running: bool, stdout: &str) -> String {
    match parse_remote_stop_outcome(stdout) {
        Some("graceful") => "Stopped sniffer.".into(),
        Some("forced") => format!(
            "Stopped sniffer (forced after it did not exit within {} s).",
            REMOTE_PID_STOP_TIMEOUT_SECS
        ),
        Some("forced-port") => {
            "Stopped sniffer (cleared a sniffer process still listening on the port).".into()
        }
        Some("port-busy") => {
            "Another process holds the sniffer HTTP port; free it or change the port in \
             Preferences."
                .into()
        }
        Some("not-running") if was_running => "Stopped sniffer.".into(),
        Some("not-running") => "Sniffer is not running.".into(),
        _ if was_running => "Stopped sniffer.".into(),
        _ => "Sniffer is not running.".into(),
    }
}

pub(crate) fn remote_stop_command_ok(stdout: &str) -> bool {
    parse_remote_stop_outcome(stdout) != Some("port-busy")
}

fn remote_status_script(config: &RemoteSnifferConfig) -> String {
    let directory_rhs = remote_directory_assignment_rhs(config.remote_directory.trim());
    format!(
        "bash -lc {}",
        quote_remote_shell_arg(&format!(
            r#"DIR={directory_rhs}
RUNNING=0
if test -f "$DIR/sniffer.pid"; then
  PID=$(cat "$DIR/sniffer.pid" 2>/dev/null || true)
  case "$PID" in
    ''|0|0*|*[!0-9]*) PID= ;;
  esac
  if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
    RUNNING=1
  fi
fi
printf 'RUNNING=%s\n' "$RUNNING""#
        ))
    )
}

fn remote_log_tail_script(config: &RemoteSnifferConfig) -> String {
    let directory_rhs = remote_directory_assignment_rhs(config.remote_directory.trim());
    format!(
        "bash -lc {}",
        quote_remote_shell_arg(&format!(
            r#"DIR={directory_rhs}
if test -f "$DIR/sniffer.log"; then
  echo "Last lines of sniffer.log:"
  tail -n 40 "$DIR/sniffer.log" || true
else
  echo "sniffer.log was not created."
fi"#
        ))
    )
}

fn sniffer_log_tail(config: &RemoteSnifferConfig) -> String {
    match run_host_command(config, &remote_log_tail_script(config)) {
        Ok(output) => output_stderr_or_stdout(&output),
        Err(error) => error,
    }
}

fn with_sniffer_log(config: &RemoteSnifferConfig, message: String) -> String {
    let tail = sniffer_log_tail(config);
    if tail.is_empty() || message.contains(&tail) {
        message
    } else {
        format!("{message}\n{tail}")
    }
}

fn is_remote_sniffer_running(
    config: &RemoteSnifferConfig,
    state: Option<&SnifferLocalState>,
) -> Result<bool, String> {
    if !config.ssh_enabled {
        if let Some(state) = state {
            return crate::sniffer_local::is_native_sniffer_running(
                state,
                config.remote_directory.trim(),
            );
        }
    }

    let output = run_host_command(config, &remote_status_script(config))?;
    if !output.status.success() {
        return Err(format!(
            "Unable to check remote sniffer status: {}",
            output_stderr_or_stdout(&output)
        ));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(stdout.lines().any(|line| line.trim() == "RUNNING=1"))
}

fn bundled_sniffer_path(app: &AppHandle) -> Result<PathBuf, String> {
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|error| format!("Unable to resolve resource directory: {error}"))?;

    let candidates = [
        resource_dir.join(SNIFFER_RESOURCE_RELATIVE),
        resource_dir.join("ham-radio-sniffer"),
        // Dev fallback: src-tauri/resources/... relative to the crate
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(SNIFFER_RESOURCE_RELATIVE),
    ];

    for candidate in candidates {
        if is_sniffer_bundle(&candidate) {
            return Ok(candidate);
        }
    }

    Err(
        "Bundled sniffer binary was not found. Rebuild the desktop app so resources/ham-radio-sniffer is included."
            .into(),
    )
}

fn is_sniffer_bundle(path: &Path) -> bool {
    path.join(BUNDLED_VERSION_FILE).is_file()
        || path.join("ham-radio-sniffer").is_file()
        || path.join("ham-radio-sniffer.exe").is_file()
        || path.join("ham-radio-sniffer-linux-aarch64").is_file()
}

fn empty_check_result(messages: Vec<String>) -> RemoteSnifferCheckResult {
    RemoteSnifferCheckResult {
        ok: false,
        node_version: None,
        yarn_available: false,
        directory_writable: false,
        sources_present: false,
        build_present: false,
        installed_version: None,
        expected_version: None,
        version_match: true,
        messages,
    }
}

fn sniffer_version_matches(
    installed: Option<&str>,
    expected: Option<&str>,
    sources_present: bool,
    build_present: bool,
) -> bool {
    if !sources_present || !build_present {
        return true;
    }

    match (installed, expected) {
        (Some(installed), Some(expected)) => installed == expected,
        (None, Some(_)) => false,
        _ => true,
    }
}

fn read_version_file(path: &Path) -> Option<String> {
    let text = std::fs::read_to_string(path).ok()?;
    let version = text.trim();

    if version.is_empty() {
        None
    } else {
        Some(version.to_string())
    }
}

fn bundled_sniffer_version(app: &AppHandle) -> Option<String> {
    let root = bundled_sniffer_path(app).ok()?;
    read_version_file(&root.join(BUNDLED_VERSION_FILE))
}

fn parse_semver_triple(version: &str) -> Option<(u32, u32, u32)> {
    let trimmed = version.trim();
    let mut parts = trimmed.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next()?.parse().ok()?;
    Some((major, minor, patch))
}

fn version_is_older_than(installed: &str, expected: &str) -> bool {
    match (
        parse_semver_triple(installed),
        parse_semver_triple(expected),
    ) {
        (Some(installed), Some(expected)) => installed < expected,
        _ => false,
    }
}

pub(crate) fn should_replace_local_sniffer(
    installed_version: Option<&str>,
    bundled_version: Option<&str>,
    build_present: bool,
) -> bool {
    if !build_present {
        return bundled_version.is_some();
    }

    match (installed_version, bundled_version) {
        (None, Some(_)) => true,
        (Some(installed), Some(bundled)) => {
            if parse_semver_triple(installed).is_none() {
                true
            } else {
                version_is_older_than(installed, bundled)
            }
        }
        _ => false,
    }
}

fn directory_writable_probe(dir: &Path) -> bool {
    if std::fs::create_dir_all(dir).is_err() {
        return false;
    }

    let probe = dir.join(".hambench-write-probe");
    match std::fs::write(&probe, b"x") {
        Ok(()) => {
            let _ = std::fs::remove_file(probe);
            true
        }
        Err(_) => false,
    }
}

#[cfg(unix)]
fn binary_is_runnable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    if !path.is_file() {
        return false;
    }

    std::fs::metadata(path)
        .ok()
        .map(|metadata| metadata.permissions().mode() & 0o111 != 0)
        .unwrap_or(false)
}

#[cfg(not(unix))]
fn binary_is_runnable(path: &Path) -> bool {
    path.is_file()
}

fn read_installed_sniffer_version(binary: &Path) -> Option<String> {
    let mut command = Command::new(binary);
    command
        .arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    command.creation_flags(crate::sniffer_local::sniffer_spawn_creation_flags());

    let output = command.output().ok()?;

    if !output.status.success() {
        return None;
    }

    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}

fn complete_sniffer_check_result(
    _remote_directory: &str,
    directory_writable: bool,
    sources_present: bool,
    build_present: bool,
    installed_version: Option<String>,
    expected_version: Option<String>,
    messages: Vec<String>,
) -> RemoteSnifferCheckResult {
    let node_version = None;
    let yarn_available = false;

    let version_match = sniffer_version_matches(
        installed_version.as_deref(),
        expected_version.as_deref(),
        sources_present,
        build_present,
    );

    RemoteSnifferCheckResult {
        ok: directory_writable
            && messages
                .iter()
                .all(|message| !message.contains("Host check failed")),
        node_version,
        yarn_available,
        directory_writable,
        sources_present,
        build_present,
        installed_version,
        expected_version,
        version_match,
        messages,
    }
}

fn append_install_status_messages(
    remote_directory: &str,
    directory_writable: bool,
    sources_present: bool,
    build_present: bool,
    installed_version: &Option<String>,
    expected_version: &Option<String>,
    messages: &mut Vec<String>,
) {
    if directory_writable {
        messages.push(format!("Install directory {remote_directory} is writable."));
    } else {
        messages.push(format!(
            "Cannot create or write to install directory {remote_directory}."
        ));
    }

    if sources_present && build_present {
        match (installed_version, expected_version) {
            (Some(installed), Some(expected)) if installed == expected => {
                messages.push(format!("Sniffer {installed} is installed."));
            }
            (Some(installed), Some(expected)) => {
                messages.push(format!(
                    "Sniffer {installed} is installed; this app ships {expected}. Run Install to update."
                ));
            }
            (None, Some(expected)) => {
                messages.push(format!(
                    "Sniffer is installed but its version could not be read. This app ships {expected}. Run Install to update."
                ));
            }
            (Some(installed), None) => {
                messages.push(format!("Sniffer {installed} is installed."));
            }
            _ => {
                messages.push("Sniffer is installed.".into());
            }
        }
    } else if sources_present {
        messages.push(
            "Sniffer binary is present but could not be run. Run Install to replace it.".into(),
        );
    } else {
        messages.push("Sniffer is not installed in that directory yet.".into());
    }
}

fn build_local_check_result(
    config: &RemoteSnifferConfig,
    expected_version: Option<String>,
) -> RemoteSnifferCheckResult {
    let remote_directory = config.remote_directory.trim();
    let binary_name = installed_binary_name(false);

    let install_dir = match crate::sniffer_local::expand_install_path(remote_directory) {
        Ok(path) => path,
        Err(error) => return empty_check_result(vec![error]),
    };

    let binary_path = install_dir.join(binary_name);
    let directory_writable = directory_writable_probe(&install_dir);
    let sources_present = binary_path.is_file();
    let build_present = binary_is_runnable(&binary_path);
    let installed_version = if build_present {
        read_installed_sniffer_version(&binary_path)
    } else {
        None
    };

    let mut messages = Vec::new();
    append_install_status_messages(
        remote_directory,
        directory_writable,
        sources_present,
        build_present,
        &installed_version,
        &expected_version,
        &mut messages,
    );

    complete_sniffer_check_result(
        remote_directory,
        directory_writable,
        sources_present,
        build_present,
        installed_version,
        expected_version,
        messages,
    )
}

fn build_check_result(
    config: &RemoteSnifferConfig,
    expected_version: Option<String>,
) -> RemoteSnifferCheckResult {
    let mut messages = Vec::new();
    let node_version = None;
    let yarn_available = false;
    let mut directory_writable = false;
    let mut sources_present = false;
    let mut build_present = false;
    let mut installed_version = None;

    if let Err(error) = validate_config(config) {
        return empty_check_result(vec![error]);
    }

    if !config.ssh_enabled {
        return build_local_check_result(config, expected_version);
    }

    let remote_directory = config.remote_directory.trim();
    let directory_rhs = remote_directory_assignment_rhs(remote_directory);

    let binary_name = installed_binary_name(config.ssh_enabled);
    let check_script = format!(
        "bash -lc {}",
        quote_remote_shell_arg(&format!(
            r#"set +e
DIR={directory_rhs}
PARENT=$(dirname "$DIR")
DIR_OK=0
if mkdir -p "$PARENT" 2>/dev/null && mkdir -p "$DIR" 2>/dev/null && test -w "$DIR"; then
  DIR_OK=1
fi
BIN_OK=0
VERSION=
if test -x "$DIR/{binary_name}"; then
  BIN_OK=1
  VERSION=$("$DIR/{binary_name}" --version 2>/dev/null || true)
fi
printf 'DIR=%s\n' "$DIR_OK"
printf 'BIN=%s\n' "$BIN_OK"
printf 'VERSION=%s\n' "$VERSION"
"#
        ))
    );

    match run_host_command(config, &check_script) {
        Ok(output) => {
            if !output.status.success() {
                messages.push(format!(
                    "Host check failed: {}",
                    output_stderr_or_stdout(&output)
                ));
            } else {
                let stdout = String::from_utf8_lossy(&output.stdout);
                for line in stdout.lines() {
                    if let Some(value) = line.strip_prefix("DIR=") {
                        directory_writable = value.trim() == "1";
                    } else if let Some(value) = line.strip_prefix("BIN=") {
                        let present = value.trim() == "1";
                        sources_present = present;
                        build_present = present;
                    } else if let Some(value) = line.strip_prefix("VERSION=") {
                        let trimmed = value.trim();
                        if !trimmed.is_empty() {
                            installed_version = Some(trimmed.to_string());
                        }
                    }
                }
            }
        }
        Err(error) => {
            return empty_check_result(vec![error]);
        }
    }

    if messages
        .iter()
        .any(|message| message.contains("Host check failed"))
    {
        return RemoteSnifferCheckResult {
            ok: false,
            node_version,
            yarn_available,
            directory_writable,
            sources_present,
            build_present,
            installed_version: installed_version.clone(),
            expected_version: expected_version.clone(),
            version_match: sniffer_version_matches(
                installed_version.as_deref(),
                expected_version.as_deref(),
                sources_present,
                build_present,
            ),
            messages,
        };
    }

    append_install_status_messages(
        remote_directory,
        directory_writable,
        sources_present,
        build_present,
        &installed_version,
        &expected_version,
        &mut messages,
    );

    complete_sniffer_check_result(
        remote_directory,
        directory_writable,
        sources_present,
        build_present,
        installed_version,
        expected_version,
        messages,
    )
}

fn linux_binary_name(machine: &str) -> Result<&'static str, String> {
    match machine.trim() {
        "aarch64" | "arm64" => Ok("ham-radio-sniffer-linux-aarch64"),
        "x86_64" | "amd64" => Ok("ham-radio-sniffer-linux-x64"),
        other => Err(format!("Unsupported sniffer host architecture: {other}")),
    }
}

fn remote_machine(config: &RemoteSnifferConfig) -> Result<String, String> {
    let output = run_host_command(config, "uname -m")?;
    require_success("Read host architecture", output)
}

fn bundled_binary_for(root: &Path, config: &RemoteSnifferConfig) -> Result<PathBuf, String> {
    if config.ssh_enabled {
        let machine = remote_machine(config)?;
        let name = linux_binary_name(&machine)?;
        let path = root.join(name);
        if path.is_file() {
            return Ok(path);
        }

        return Err(format!(
            "This app does not include a Linux {machine} sniffer binary ({name}). Rebuild HamBench so that binary is bundled."
        ));
    }

    let name = installed_binary_name(false);
    let path = root.join(name);
    if path.is_file() {
        return Ok(path);
    }

    Err(
        "Bundled sniffer binary was not found. Rebuild the desktop app so resources/ham-radio-sniffer includes ham-radio-sniffer."
            .into(),
    )
}

fn mark_executable(path: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut permissions = std::fs::metadata(path)
            .map_err(|error| format!("Unable to read {}: {error}", path.display()))?
            .permissions();
        permissions.set_mode(0o755);
        std::fs::set_permissions(path, permissions)
            .map_err(|error| format!("Unable to mark {} executable: {error}", path.display()))?;
    }
    let _ = path;
    Ok(())
}

fn install_sniffer_binary(app: &AppHandle, config: &RemoteSnifferConfig) -> Result<(), String> {
    let root = bundled_sniffer_path(app)?;
    let source = bundled_binary_for(&root, config)?;
    let install_directory = config.remote_directory.trim();
    let binary_name = installed_binary_name(config.ssh_enabled);

    if !config.ssh_enabled {
        let destination_dir = crate::sniffer_local::expand_install_path(install_directory)?;
        std::fs::create_dir_all(&destination_dir)
            .map_err(|error| format!("Unable to create {}: {error}", destination_dir.display()))?;
        let destination = destination_dir.join(binary_name);
        std::fs::copy(&source, &destination).map_err(|error| {
            format!(
                "Unable to copy {} to {}: {error}",
                source.display(),
                destination.display()
            )
        })?;
        mark_executable(&destination)?;
        return Ok(());
    }

    let directory_rhs = remote_directory_assignment_rhs(install_directory);
    require_success(
        "Create install directory",
        run_host_command(
            config,
            &format!(
                "bash -lc {}",
                quote_remote_shell_arg(&format!("DIR={directory_rhs}; mkdir -p \"$DIR\""))
            ),
        )?,
    )?;

    let remote_target = format!(
        "{}:{}/{}",
        config.ssh_host.trim(),
        install_directory,
        binary_name
    );
    let scp_args = scp_upload_args(
        config,
        &source.display().to_string(),
        &remote_target,
    );
    let scp_output = run_command("scp", &scp_args)?;
    if !scp_output.status.success() {
        return Err(format!(
            "Upload failed: {}",
            output_stderr_or_stdout(&scp_output)
        ));
    }

    let chmod = format!(
        "bash -lc {}",
        quote_remote_shell_arg(&format!(
            "DIR={directory_rhs}; chmod +x \"$DIR/{binary_name}\""
        ))
    );
    require_success("Mark sniffer executable", run_host_command(config, &chmod)?)?;
    Ok(())
}

fn install_remote_sniffer_inner(
    app: &AppHandle,
    config: &RemoteSnifferConfig,
) -> Result<RemoteSnifferCommandResult, String> {
    let check = build_check_result(config, bundled_sniffer_version(app));
    if !check.ok {
        return Ok(RemoteSnifferCommandResult {
            ok: false,
            message: check
                .messages
                .into_iter()
                .filter(|message| {
                    !message.ends_with(" is OK.")
                        && !message.contains("is available")
                        && !message.contains("is writable")
                })
                .collect::<Vec<_>>()
                .join(" "),
        });
    }

    install_sniffer_binary(app, config)?;

    Ok(RemoteSnifferCommandResult {
        ok: true,
        message: format!(
            "Copied the sniffer binary to {}.",
            config.remote_directory.trim()
        ),
    })
}

fn start_script_reported_ready(output: &Output) -> bool {
    output_stderr_or_stdout(output).contains("Sniffer is ready")
}

fn sniffer_display_host(config: &RemoteSnifferConfig) -> String {
    if config.ssh_enabled {
        let host = config.ssh_host.trim();
        host.rsplit_once('@')
            .map(|(_, rest)| rest.to_string())
            .filter(|rest| !rest.is_empty())
            .unwrap_or_else(|| host.to_string())
    } else {
        bind_host(config).to_string()
    }
}

fn started_sniffer_message(config: &RemoteSnifferConfig) -> String {
    format!(
        "Started sniffer on {} (listening on {}:{}). The Sniffer tab connects to {}.",
        sniffer_display_host(config),
        bind_host(config),
        config.port,
        suggested_sniffer_url(config)
    )
}

fn native_start_options(config: &RemoteSnifferConfig) -> NativeStartOptions {
    NativeStartOptions {
        install_directory: config.remote_directory.clone(),
        port: config.port,
        bind_host: bind_host(config).to_string(),
    }
}

fn start_remote_sniffer_inner(
    app: &AppHandle,
    state: &SnifferLocalState,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferCommandResult, String> {
    validate_config(&config)?;

    if is_remote_sniffer_running(&config, Some(state))? {
        return Ok(RemoteSnifferCommandResult {
            ok: true,
            message: "Sniffer is already running.".into(),
        });
    }

    let bundled_version = bundled_sniffer_version(app);
    let check = build_check_result(&config, bundled_version.clone());
    if !check.ok {
        return Ok(RemoteSnifferCommandResult {
            ok: false,
            message: check.messages.join(" "),
        });
    }

    if !config.ssh_enabled {
        if should_replace_local_sniffer(
            check.installed_version.as_deref(),
            bundled_version.as_deref(),
            check.build_present,
        ) {
            install_sniffer_binary(app, &config)?;
        }

        match crate::sniffer_local::start_native_sniffer(app, state, &native_start_options(&config))
        {
            Ok(message) => Ok(RemoteSnifferCommandResult {
                ok: true,
                message: format!(
                    "{} The Sniffer tab connects to {}.",
                    message,
                    suggested_sniffer_url(&config)
                ),
            }),
            Err(message) => Ok(RemoteSnifferCommandResult { ok: false, message }),
        }
    } else {
        let output = run_host_command(&config, &remote_start_script(&config))?;
        let running = is_remote_sniffer_running(&config, Some(state)).unwrap_or(false);

        if output.status.success() || start_script_reported_ready(&output) || running {
            return Ok(RemoteSnifferCommandResult {
                ok: true,
                message: started_sniffer_message(&config),
            });
        }

        let detail = output_stderr_or_stdout(&output);
        let message = if detail.is_empty() {
            "Start sniffer failed".to_string()
        } else {
            format!("Start sniffer failed: {detail}")
        };
        let message = with_sniffer_log(&config, message);
        let _ = run_host_command(&config, &remote_stop_script(&config));
        Ok(RemoteSnifferCommandResult { ok: false, message })
    }
}

fn stop_remote_sniffer_inner(
    state: &SnifferLocalState,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferCommandResult, String> {
    validate_config(&config)?;
    let was_running = is_remote_sniffer_running(&config, Some(state)).unwrap_or(false);

    if !config.ssh_enabled {
        let message = crate::sniffer_local::stop_native_sniffer(
            state,
            &config.remote_directory,
            config.port,
        )?;
        return Ok(RemoteSnifferCommandResult { ok: true, message });
    }

    let output = run_host_command(&config, &remote_stop_script(&config))?;
    let stdout = output_stderr_or_stdout(&output);
    let stop_outcome = parse_remote_stop_outcome(&stdout);

    if !output.status.success() && stop_outcome.is_none() {
        let message = if stdout.trim().is_empty() {
            "Stop sniffer failed.".into()
        } else {
            stdout.trim().into()
        };
        return Ok(RemoteSnifferCommandResult { ok: false, message });
    }

    let message = remote_stop_message_from_stdout(was_running, &stdout);
    let ok = remote_stop_command_ok(&stdout);

    Ok(RemoteSnifferCommandResult { ok, message })
}

pub(crate) fn remote_capture_file_name(log_file: &str) -> Result<String, String> {
    let trimmed = log_file.trim();

    if trimmed.is_empty() {
        return Err("Capture file name is required.".into());
    }

    if trimmed.len() > MAX_CAPTURE_FILE_NAME_LEN {
        return Err("Capture file name is too long.".into());
    }

    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.starts_with('.') {
        return Err("Invalid capture file name.".into());
    }

    if !trimmed.ends_with(".json") {
        return Err("Capture file must be a .json file.".into());
    }

    if !trimmed.chars().all(|c| {
        c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-')
    }) {
        return Err("Invalid capture file name.".into());
    }

    Ok(trimmed.to_string())
}

fn sanitize_cache_dir_segment(value: &str) -> String {
    value
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') {
                c
            } else {
                '_'
            }
        })
        .collect()
}

pub(crate) fn ssh_hostname_cache_segment(hostname: &str) -> String {
    let segment = sanitize_cache_dir_segment(hostname.trim());
    if segment.is_empty() || segment == "." || segment == ".." {
        "remote-host".into()
    } else {
        segment
    }
}

fn ssh_hostname_for_cache(config: &RemoteSnifferConfig) -> String {
    let host = config.ssh_host.trim();
    let hostname = host
        .rsplit_once('@')
        .map(|(_, rest)| rest)
        .unwrap_or(host);
    ssh_hostname_cache_segment(hostname)
}

fn remote_capture_read_script(config: &RemoteSnifferConfig, file_name: &str) -> String {
    let directory_rhs = remote_directory_assignment_rhs(config.remote_directory.trim());
    let safe_name = quote_remote_shell_arg(file_name);
    format!(
        "bash -c {}",
        quote_remote_shell_arg(&format!(
            r#"set -euo pipefail
DIR={directory_rhs}
FILE={safe_name}
cd "$DIR"
if ! test -f "./$FILE"; then
  echo "Capture file ./$FILE was not found; turn Bridge ports off first." >&2
  exit 3
fi
BYTES=$(wc -c < "./$FILE" | tr -d ' ')
if [ "$BYTES" -gt {max_bytes} ]; then
  echo "capture too large" >&2
  exit 4
fi
cat "./$FILE""#,
            max_bytes = MAX_REMOTE_CAPTURE_BYTES
        ))
    )
}

fn local_cached_capture_path(
    app: &AppHandle,
    config: &RemoteSnifferConfig,
    file_name: &str,
) -> Result<PathBuf, String> {
    let storage = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Unable to resolve app data directory: {error}"))?
        .join("sniffer-captures")
        .join(ssh_hostname_for_cache(config));
    std::fs::create_dir_all(&storage)
        .map_err(|error| format!("Unable to create capture cache directory: {error}"))?;
    Ok(storage.join(file_name))
}

fn fetch_remote_sniffer_capture_inner(
    app: &AppHandle,
    config: &RemoteSnifferConfig,
    log_file: &str,
) -> Result<String, String> {
    validate_config(config)?;

    if !config.ssh_enabled {
        return Err("Copying the remote capture requires SSH; use Save capture.".into());
    }

    let file_name = remote_capture_file_name(log_file)?;
    let output = run_host_command(config, &remote_capture_read_script(config, &file_name))?;

    if !output.status.success() {
        if output.status.code() == Some(4) {
            return Err("Capture is too large.".into());
        }

        let detail = output_stderr_or_stdout(&output);

        return Err(if detail.is_empty() {
            "Failed to read remote capture file.".into()
        } else {
            detail
        });
    }

    serde_json::from_slice::<serde_json::Value>(&output.stdout)
        .map_err(|_| "Remote capture file is not valid JSON.".to_string())?;

    let destination = local_cached_capture_path(app, config, &file_name)?;
    std::fs::write(&destination, &output.stdout).map_err(|error| {
        format!(
            "Unable to write local capture copy to {}: {error}",
            destination.display()
        )
    })?;

    Ok(destination.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn fetch_remote_sniffer_capture(
    app: AppHandle,
    config: RemoteSnifferConfig,
    log_file: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch_remote_sniffer_capture_inner(&app, &config, &log_file)
    })
    .await
    .map_err(|error| format!("Fetch capture task failed: {error}"))?
}

#[tauri::command]
pub async fn check_remote_sniffer_host(
    app: AppHandle,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferCheckResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let expected = bundled_sniffer_version(&app);
        build_check_result(&config, expected)
    })
    .await
    .map_err(|error| format!("Host check task failed: {error}"))
}

#[tauri::command]
pub async fn install_remote_sniffer(
    app: AppHandle,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferCommandResult, String> {
    tauri::async_runtime::spawn_blocking(move || install_remote_sniffer_inner(&app, &config))
        .await
        .map_err(|error| format!("Install task failed: {error}"))?
}

#[tauri::command]
pub async fn start_remote_sniffer(
    app: AppHandle,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferCommandResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SnifferLocalState>();
        start_remote_sniffer_inner(&app, &state, config)
    })
    .await
    .map_err(|error| format!("Start task failed: {error}"))?
}

#[tauri::command]
pub async fn stop_remote_sniffer(
    app: AppHandle,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferCommandResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SnifferLocalState>();
        stop_remote_sniffer_inner(&state, config)
    })
    .await
    .map_err(|error| format!("Stop task failed: {error}"))?
}

#[tauri::command]
pub async fn remote_sniffer_status(
    app: AppHandle,
    config: RemoteSnifferConfig,
) -> Result<RemoteSnifferStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SnifferLocalState>();
        Ok(RemoteSnifferStatus {
            running: is_remote_sniffer_running(&config, Some(&state))?,
        })
    })
    .await
    .map_err(|error| format!("Status task failed: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::{
        build_local_check_result, local_host_uses_shell, quote_remote_shell_arg, read_version_file,
        remote_capture_file_name, remote_capture_read_script, remote_directory_assignment_rhs,
        remote_launch_command, remote_start_script, remote_status_script,
        parse_remote_stop_outcome, remote_stop_command_ok, remote_stop_message_from_stdout,
        remote_sniffer_port_cleanup_probe_script, remote_stop_script, remote_stop_script_body,
        run_host_command, scp_upload_args,
        should_replace_local_sniffer, sniffer_version_matches, ssh_base_args,
        ssh_hostname_cache_segment, started_sniffer_message, suggested_sniffer_url, validate_config,
        RemoteSnifferConfig, MAX_REMOTE_CAPTURE_BYTES,
    };
    use std::path::{Path, PathBuf};

    fn sample_config() -> RemoteSnifferConfig {
        RemoteSnifferConfig {
            ssh_enabled: true,
            ssh_host: "pi@raspberrypi.local".into(),
            ssh_port: 22,
            remote_directory: "~/ham-radio-sniffer".into(),
            remote_start_command: "./ham-radio-sniffer".into(),
            port: 3010,
            bind_host: "0.0.0.0".into(),
        }
    }

    #[test]
    fn start_script_binds_all_interfaces_and_detaches() {
        let script = remote_start_script(&sample_config());
        assert!(script.contains("HOST=0.0.0.0"));
        assert!(script.contains("PORT=3010"));
        assert!(script.contains("nohup \"$DIR/ham-radio-sniffer\""));
        assert!(script.contains("sniffer.log"));
        assert!(script.contains("sniffer.pid"));
        assert!(script.contains("SNIFFER_HEALTH_URL=http://127.0.0.1:3010/api/health"));
        assert!(script.contains("curl -fsS"));
        assert!(script.contains("disown"));
        assert!(script.contains("Last lines of sniffer.log"));
        assert!(!script.contains("pkill"));
        assert!(!script.contains("-L"));
        assert!(!script.contains("HOST=127.0.0.1"));
        assert!(!script.contains("NITRO_HOST"));
        assert!(!script.contains("node"));
    }

    #[test]
    fn start_script_can_bind_loopback_for_local_installs() {
        let mut config = sample_config();
        config.ssh_enabled = false;
        config.bind_host = "127.0.0.1".into();
        let script = remote_start_script(&config);
        assert!(script.contains("HOST=127.0.0.1"));
        assert!(!script.contains("HOST=0.0.0.0"));
        assert!(!script.contains("NITRO_HOST"));
    }

    #[test]
    fn default_and_legacy_start_commands_launch_the_binary() {
        assert_eq!(
            remote_launch_command("./ham-radio-sniffer", "ham-radio-sniffer"),
            "\"$DIR/ham-radio-sniffer\""
        );
        assert_eq!(
            remote_launch_command("yarn start", "ham-radio-sniffer"),
            "\"$DIR/ham-radio-sniffer\""
        );
        assert_eq!(
            remote_launch_command(
                "SNIFFER_LOG_LEVEL=debug ./custom-sniffer",
                "ham-radio-sniffer"
            ),
            "SNIFFER_LOG_LEVEL=debug ./custom-sniffer"
        );
    }

    #[test]
    fn suggested_url_uses_the_ssh_hostname_and_listen_port() {
        assert_eq!(
            suggested_sniffer_url(&sample_config()),
            "http://raspberrypi.local:3010"
        );
    }

    #[test]
    fn stop_script_waits_for_graceful_exit_before_force_kill() {
        let body = remote_stop_script_body(&sample_config(), 50);
        assert!(body.contains("kill -TERM"));
        assert!(body.contains("sleep 0.1"));
        assert!(body.contains("kill -KILL"));
        assert!(body.contains("/api/sniffer/stop"));
        assert!(body.contains("STOP_RESULT"));
        assert!(body.contains("printf"));
        assert!(body.contains("cleanup_sniffer_port_listeners"));
        assert!(body.contains("pid_managed_by_sniffer_dir"));
        assert!(body.contains("sniffer.pid"));
        assert!(body.contains("port-busy"));
        assert!(body.contains("0|0*"));
        assert!(!body.contains("fuser -k"));

        let wrapped = remote_stop_script(&sample_config());
        assert!(wrapped.contains("3010"));
        assert!(!wrapped.contains("pkill"));
    }

    #[test]
    fn stop_message_reflects_stop_outcome() {
        assert_eq!(
            remote_stop_message_from_stdout(true, "STOP=graceful\n"),
            "Stopped sniffer."
        );
        assert_eq!(
            remote_stop_message_from_stdout(true, "STOP=forced\n"),
            "Stopped sniffer (forced after it did not exit within 5 s)."
        );
        assert_eq!(
            remote_stop_message_from_stdout(true, "STOP=forced-port\n"),
            "Stopped sniffer (cleared a sniffer process still listening on the port)."
        );
        assert_eq!(
            remote_stop_message_from_stdout(true, "STOP=port-busy\n"),
            "Another process holds the sniffer HTTP port; free it or change the port in Preferences."
        );
        assert_eq!(
            remote_stop_message_from_stdout(false, "STOP=not-running\n"),
            "Sniffer is not running."
        );
    }

    #[test]
    fn remote_stop_command_ok_rejects_port_busy() {
        assert!(!remote_stop_command_ok("STOP=port-busy\n"));
        assert!(remote_stop_command_ok("STOP=graceful\n"));
        assert!(remote_stop_command_ok("STOP=forced\n"));
        assert!(remote_stop_command_ok("STOP=forced-port\n"));
        assert!(parse_remote_stop_outcome("noise\nSTOP=forced\n").is_some());
    }

    #[test]
    fn remote_config_defaults_ssh_port_when_missing() {
        let config: RemoteSnifferConfig = serde_json::from_str(
            r#"{
              "sshEnabled": true,
              "sshHost": "pi@host",
              "remoteDirectory": "/opt/sniffer",
              "remoteStartCommand": "./ham-radio-sniffer",
              "port": 3010
            }"#,
        )
        .expect("parse config");
        assert_eq!(config.ssh_port, 22);
    }

    #[test]
    fn validate_config_rejects_zero_ssh_port() {
        let mut config = sample_config();
        config.ssh_port = 0;
        let message = validate_config(&config).expect_err("zero port");
        assert!(message.contains("65535"));
    }

    #[test]
    fn already_running_phrase_is_not_used_in_started_message() {
        assert!(
            "Sniffer is already running."
                .to_lowercase()
                .contains("already running")
        );
        let started = started_sniffer_message(&sample_config());
        assert!(!started.to_lowercase().contains("already running"));
    }

    #[test]
    fn started_message_mentions_sniffer_tab_not_radio_arrow() {
        let message = started_sniffer_message(&sample_config());
        assert!(message.contains("Sniffer tab connects"));
        assert!(message.contains("http://raspberrypi.local:3010"));
        assert!(!message.contains("Radio →"));
        assert!(!message.to_lowercase().contains("already running"));
    }

    #[test]
    fn ssh_and_scp_args_include_custom_ssh_port() {
        let mut config = sample_config();
        config.ssh_port = 2222;
        let ssh = ssh_base_args(&config);
        assert_eq!(ssh[0], "-p");
        assert_eq!(ssh[1], "2222");
        let scp = scp_upload_args(&config, "/tmp/ham-radio-sniffer", "pi@host:~/sniffer/bin");
        assert_eq!(scp[0], "-P");
        assert_eq!(scp[1], "2222");
    }

    #[test]
    fn remote_capture_file_name_rejects_path_traversal() {
        assert!(remote_capture_file_name("radio-sniffer-2026-12-05T13-00-00-000Z.json").is_ok());
        assert!(remote_capture_file_name("../evil.json").is_err());
        assert!(remote_capture_file_name("/abs.json").is_err());
        assert!(remote_capture_file_name("x.txt").is_err());
        assert!(remote_capture_file_name("a;b.json").is_err());
        assert!(remote_capture_file_name(".json").is_err());
        assert!(remote_capture_file_name("").is_err());
        assert!(remote_capture_file_name(&format!("{}.json", "a".repeat(300))).is_err());
    }

    #[test]
    fn ssh_hostname_cache_segment_rejects_dot_entries() {
        assert_eq!(ssh_hostname_cache_segment(".."), "remote-host");
        assert_eq!(ssh_hostname_cache_segment("."), "remote-host");
        assert_eq!(ssh_hostname_cache_segment("pi.local"), "pi.local");
    }

    #[test]
    fn remote_capture_read_script_quotes_file_and_expands_home() {
        let script = remote_capture_read_script(&sample_config(), "radio-sniffer-test.json");
        assert!(script.contains("radio-sniffer-test.json"));
        assert!(script.contains("$HOME"));
        assert!(script.contains("exit 3"));
        assert!(script.contains("wc -c"));
        assert!(script.contains("capture too large"));
        assert!(script.contains("exit 4"));
        assert!(script.contains(&MAX_REMOTE_CAPTURE_BYTES.to_string()));
    }

    #[cfg(unix)]
    #[test]
    fn remote_stop_script_gracefully_stops_trapping_child() {
        use std::process::{Command, Stdio};
        use std::time::Duration;

        let temp = std::env::temp_dir().join(format!(
            "hambench-remote-stop-grace-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");

        let mut child = Command::new("bash")
            .arg("-c")
            .arg("trap 'exit 0' TERM; while true; do sleep 0.2; done")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn child");

        std::thread::sleep(std::time::Duration::from_millis(100));

        let pid = child.id();
        std::fs::write(temp.join("sniffer.pid"), pid.to_string()).expect("write pid");

        let (exit_tx, exit_rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let _ = exit_tx.send(child.wait());
        });

        let mut config = sample_config();
        config.remote_directory = temp.to_string_lossy().into_owned();
        config.port = 39010;

        let stop_output = Command::new("bash")
            .arg("-c")
            .arg(remote_stop_script_body(&config, 50))
            .output()
            .expect("run remote stop");

        let stdout = String::from_utf8_lossy(&stop_output.stdout);
        let stderr = String::from_utf8_lossy(&stop_output.stderr);
        assert!(
            stdout.contains("STOP=graceful"),
            "unexpected stop output (stdout={stdout:?}, stderr={stderr:?}, status={:?})",
            stop_output.status
        );

        exit_rx
            .recv_timeout(Duration::from_secs(3))
            .expect("child did not exit after graceful stop")
            .expect("wait status");

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    #[test]
    fn remote_stop_script_force_kills_term_ignoring_child() {
        use std::process::{Command, Stdio};
        use std::time::{Duration, Instant};

        let temp = std::env::temp_dir().join(format!(
            "hambench-remote-stop-forced-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");

        let mut child = Command::new("bash")
            .arg("-c")
            .arg("trap '' TERM; while true; do sleep 0.2; done")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn child");

        std::thread::sleep(std::time::Duration::from_millis(100));

        let pid = child.id();
        std::fs::write(temp.join("sniffer.pid"), pid.to_string()).expect("write pid");

        let (exit_tx, exit_rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let _ = exit_tx.send(child.wait());
        });

        let mut config = sample_config();
        config.remote_directory = temp.to_string_lossy().into_owned();
        config.port = 39011;

        let started = Instant::now();
        let stop_output = Command::new("bash")
            .arg("-c")
            .arg(remote_stop_script_body(&config, 8))
            .output()
            .expect("run remote stop");
        let elapsed = started.elapsed();

        let stdout = String::from_utf8_lossy(&stop_output.stdout);
        assert!(stdout.contains("STOP=forced"), "stdout={stdout:?}");
        assert!(elapsed < Duration::from_secs(4));

        exit_rx
            .recv_timeout(Duration::from_secs(3))
            .expect("child did not exit after forced stop")
            .expect("wait status");

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    fn fuser_available() -> bool {
        std::process::Command::new("fuser")
            .arg("-V")
            .output()
            .map(|output| output.status.success())
            .unwrap_or(false)
    }

    #[cfg(unix)]
    #[test]
    fn remote_stop_leaves_unrelated_port_listener_running() {
        if !fuser_available() {
            return;
        }

        use std::process::{Command, Stdio};
        use std::time::Duration;

        let temp = std::env::temp_dir().join(format!(
            "hambench-remote-stop-port-busy-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");

        let port_file = temp.join("listener-port.txt");
        let mut listener = Command::new("python3")
            .arg("-c")
            .arg(format!(
                "import socket,time;s=socket.socket();\
s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);s.bind(('127.0.0.1',0));\
s.listen();open({},'w').write(str(s.getsockname()[1]));time.sleep(120)",
                quote_remote_shell_arg(&port_file.to_string_lossy())
            ))
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("listener");

        let port = {
            let deadline = std::time::Instant::now() + Duration::from_secs(5);
            loop {
                if let Ok(port_text) = std::fs::read_to_string(&port_file) {
                    if let Ok(port) = port_text.trim().parse::<u16>() {
                        break port;
                    }
                }
                if std::time::Instant::now() > deadline {
                    panic!("timed out waiting for listener port file");
                }
                std::thread::sleep(Duration::from_millis(50));
            }
        };

        let mut config = sample_config();
        config.remote_directory = temp.to_string_lossy().into_owned();
        config.port = port;

        let stop_output = Command::new("bash")
            .arg("-c")
            .arg(remote_stop_script_body(&config, 10))
            .output()
            .expect("run remote stop");

        let stdout = String::from_utf8_lossy(&stop_output.stdout);
        assert!(stdout.contains("STOP=port-busy"), "stdout={stdout:?}");
        assert_eq!(listener.try_wait().unwrap(), None);

        let _ = listener.kill();
        let _ = listener.wait();
        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    #[test]
    fn remote_stop_clears_managed_port_listener_in_install_dir() {
        if !fuser_available() {
            return;
        }

        use std::process::{Command, Stdio};
        use std::time::Duration;

        let temp = std::env::temp_dir().join(format!(
            "hambench-remote-stop-forced-port-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");

        let port_file = temp.join("listener-port.txt");
        let mut listener = Command::new("python3")
            .current_dir(&temp)
            .arg("-c")
            .arg(
                "import socket,time;s=socket.socket();\
s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);s.bind(('127.0.0.1',0));\
s.listen();open('listener-port.txt','w').write(str(s.getsockname()[1]));time.sleep(120)",
            )
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("listener");

        let port = {
            let deadline = std::time::Instant::now() + Duration::from_secs(5);
            loop {
                if let Ok(port_text) = std::fs::read_to_string(&port_file) {
                    if let Ok(port) = port_text.trim().parse::<u16>() {
                        break port;
                    }
                }
                if std::time::Instant::now() > deadline {
                    panic!("timed out waiting for listener port file");
                }
                std::thread::sleep(Duration::from_millis(50));
            }
        };

        let mut config = sample_config();
        config.remote_directory = temp.to_string_lossy().into_owned();
        config.port = port;

        assert_eq!(
            listener.try_wait().unwrap(),
            None,
            "managed listener exited before stop"
        );
        let fuser_sees_port = Command::new("fuser")
            .arg(format!("{port}/tcp"))
            .output()
            .map(|output| output.status.success())
            .unwrap_or(false);
        if !fuser_sees_port {
            return;
        }

        let probe = format!(
            "set +e\nDIR={}\ncd \"$DIR\" || exit 1\nexport PORT={}\n{}",
            quote_remote_shell_arg(&temp.to_string_lossy()),
            port,
            remote_sniffer_port_cleanup_probe_script()
        );
        let stop_output = Command::new("bash")
            .arg("-c")
            .arg(&probe)
            .output()
            .expect("run port cleanup");

        let stdout = String::from_utf8_lossy(&stop_output.stdout);
        assert!(
            stdout.contains("STOP=forced-port"),
            "stdout={stdout:?}, port={port}, dir={}",
            temp.display()
        );
        assert!(
            listener.try_wait().unwrap().is_some(),
            "managed listener should exit"
        );

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    #[test]
    fn capture_size_check_runs_before_cat() {
        use std::process::Command;

        let temp = std::env::temp_dir().join(format!(
            "hambench-capture-size-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");
        std::fs::write(temp.join("radio-sniffer-test.json"), vec![b' '; 64]).expect("write");

        let script = format!(
            r#"set -euo pipefail
DIR='{}'
FILE='radio-sniffer-test.json'
cd "$DIR"
BYTES=$(wc -c < "./$FILE" | tr -d ' ')
if [ "$BYTES" -gt 16 ]; then
  echo "capture too large" >&2
  exit 4
fi
cat "./$FILE""#,
            temp.display()
        );
        let output = Command::new("bash")
            .arg("-c")
            .arg(script)
            .output()
            .expect("run size check");
        assert_eq!(output.status.code(), Some(4));
        assert!(
            String::from_utf8_lossy(&output.stderr).contains("capture too large"),
            "stderr={:?}",
            output.stderr
        );
        assert!(output.stdout.is_empty());

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[test]
    fn status_script_uses_the_pidfile() {
        let script = remote_status_script(&sample_config());
        assert!(script.contains("sniffer.pid"));
        assert!(script.contains("RUNNING="));
        assert!(script.contains("0|0*"));
        assert!(!script.contains("pgrep"));
        assert!(!script.contains("pkill"));
    }

    #[test]
    fn quotes_single_quotes_for_bash() {
        assert_eq!(
            quote_remote_shell_arg("/tmp/o'sniffer"),
            "'/tmp/o'\\''sniffer'"
        );
    }

    #[test]
    fn expands_home_prefix_for_remote_directory() {
        assert_eq!(remote_directory_assignment_rhs("~"), "\"$HOME\"");
        assert_eq!(
            remote_directory_assignment_rhs("~/ham-radio-sniffer"),
            "\"$HOME/ham-radio-sniffer\""
        );
        assert_eq!(
            remote_directory_assignment_rhs("/opt/sniffer"),
            "'/opt/sniffer'"
        );
    }

    #[test]
    fn version_match_is_skipped_until_the_sniffer_is_installed() {
        assert!(sniffer_version_matches(None, Some("0.2.0"), false, false));
        assert!(sniffer_version_matches(
            Some("0.1.0"),
            Some("0.2.0"),
            true,
            false
        ));
        assert!(!sniffer_version_matches(
            Some("0.1.0"),
            Some("0.2.0"),
            true,
            true
        ));
        assert!(sniffer_version_matches(
            Some("0.2.0"),
            Some("0.2.0"),
            true,
            true
        ));
        assert!(!sniffer_version_matches(None, Some("0.2.0"), true, true));
    }

    #[test]
    fn reads_version_from_the_bundled_version_file() {
        let path =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/ham-radio-sniffer/version");
        let version = read_version_file(&path).expect("bundled sniffer version");
        assert!(version.split('.').count() >= 3, "{version}");
    }

    #[test]
    fn local_host_management_never_uses_shell() {
        assert!(!local_host_uses_shell());
        let mut config = sample_config();
        config.ssh_enabled = false;
        assert!(run_host_command(&config, "echo test").is_err());
    }

    #[test]
    fn should_replace_when_binary_missing_or_older() {
        assert!(should_replace_local_sniffer(None, Some("0.1.1"), false));
        assert!(should_replace_local_sniffer(Some("0.1.0"), Some("0.1.1"), true));
        assert!(!should_replace_local_sniffer(Some("0.1.1"), Some("0.1.1"), true));
        assert!(!should_replace_local_sniffer(Some("0.2.0"), Some("0.1.1"), true));
        assert!(should_replace_local_sniffer(Some("not-a-semver"), Some("0.1.1"), true));
    }

    #[test]
    fn native_local_check_uses_filesystem_not_shell() {
        let temp = std::env::temp_dir().join(format!(
            "hambench-sniffer-check-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");

        let config = RemoteSnifferConfig {
            ssh_enabled: false,
            ssh_host: String::new(),
            ssh_port: 22,
            remote_directory: temp.to_string_lossy().into_owned(),
            remote_start_command: "./ham-radio-sniffer".into(),
            port: 3010,
            bind_host: "127.0.0.1".into(),
        };

        let check = build_local_check_result(&config, Some("0.1.1".into()));
        assert!(check.ok);
        assert!(check.directory_writable);
        assert!(!check.build_present);

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    fn write_fake_sniffer_script(dir: &Path, version_line: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;

        let binary = dir.join("ham-radio-sniffer");
        let script = format!(
            "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then echo {version_line}; fi\nexit 0\n"
        );
        std::fs::write(&binary, script).expect("write fake sniffer");
        let mut permissions = std::fs::metadata(&binary)
            .expect("metadata")
            .permissions();
        permissions.set_mode(0o755);
        std::fs::set_permissions(&binary, permissions).expect("chmod +x");
        binary
    }

    #[cfg(unix)]
    fn local_check_config_for_dir(dir: &Path) -> RemoteSnifferConfig {
        RemoteSnifferConfig {
            ssh_enabled: false,
            ssh_host: String::new(),
            ssh_port: 22,
            remote_directory: dir.to_string_lossy().into_owned(),
            remote_start_command: "./ham-radio-sniffer".into(),
            port: 3010,
            bind_host: "127.0.0.1".into(),
        }
    }

    #[cfg(unix)]
    #[test]
    fn native_local_check_reads_version_from_executable_probe() {
        let temp = std::env::temp_dir().join(format!(
            "hambench-sniffer-version-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");
        write_fake_sniffer_script(&temp, "0.1.1");

        let check = build_local_check_result(&local_check_config_for_dir(&temp), Some("0.1.1".into()));
        assert!(check.ok);
        assert!(check.build_present);
        assert_eq!(check.installed_version.as_deref(), Some("0.1.1"));
        assert!(check.version_match);
        assert!(
            !check
                .messages
                .iter()
                .any(|m| m.contains("not installed")),
            "expected installed message, got {:?}",
            check.messages
        );

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    #[test]
    fn native_local_check_marks_version_mismatch_without_failing_ok() {
        let temp = std::env::temp_dir().join(format!(
            "hambench-sniffer-mismatch-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");
        write_fake_sniffer_script(&temp, "0.1.0");

        let check = build_local_check_result(&local_check_config_for_dir(&temp), Some("0.1.1".into()));
        assert!(check.ok);
        assert!(check.build_present);
        assert_eq!(check.installed_version.as_deref(), Some("0.1.0"));
        assert!(!check.version_match);

        let _ = std::fs::remove_dir_all(&temp);
    }

    #[cfg(unix)]
    #[test]
    fn native_local_check_non_executable_binary_is_not_build_present() {
        use std::os::unix::fs::PermissionsExt;

        let temp = std::env::temp_dir().join(format!(
            "hambench-sniffer-nonexec-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp);
        std::fs::create_dir_all(&temp).expect("temp dir");

        let binary = temp.join("ham-radio-sniffer");
        std::fs::write(&binary, b"#!/bin/sh\necho 0.1.1\n").expect("write binary");
        let mut permissions = std::fs::metadata(&binary)
            .expect("metadata")
            .permissions();
        permissions.set_mode(0o644);
        std::fs::set_permissions(&binary, permissions).expect("chmod 644");

        let check = build_local_check_result(&local_check_config_for_dir(&temp), Some("0.1.1".into()));
        assert!(check.ok);
        assert!(check.sources_present);
        assert!(!check.build_present);
        assert!(check.installed_version.is_none());

        let _ = std::fs::remove_dir_all(&temp);
    }
}
