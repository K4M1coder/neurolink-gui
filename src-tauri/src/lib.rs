use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::io::Write;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, State};

#[cfg(windows)]
mod openai_windows;
mod startup_profile;

struct ProcessState {
    children: Arc<Mutex<HashMap<String, Child>>>,
    stdin: Arc<Mutex<HashMap<String, Arc<Mutex<ChildStdin>>>>>,
    cancelled: Arc<Mutex<HashSet<String>>>,
}

#[derive(Deserialize)]
struct RunRequest {
    executable: Option<String>,
    args: Vec<String>,
    cwd: Option<String>,
    distro: Option<String>,
}

#[derive(Deserialize)]
struct EnvironmentRequest {
    distro: Option<String>,
}

#[derive(Deserialize)]
struct ManageRequest {
    action: String,
    distro: Option<String>,
}

#[derive(Deserialize)]
struct ConfigRequest {
    path: Option<String>,
    distro: Option<String>,
    content: Option<String>,
    expected_content: Option<String>,
    cwd: Option<String>,
}

#[derive(Deserialize)]
struct OpenAIRequest {
    directory: String,
    api_key: String,
    model: String,
    distro: Option<String>,
}

#[tauri::command]
fn create_openai_env(request: OpenAIRequest) -> Result<(), String> {
    startup_profile::check_path(Path::new(&request.directory))?;
    if request.distro.is_some() {
        return Err("OpenAI configuration creation is unavailable for WSL".to_string());
    }
    let key = Regex::new(r"^sk-[A-Za-z0-9_-]{20,}$").expect("valid key pattern");
    let model = Regex::new(r"^[A-Za-z0-9._-]+$").expect("valid model pattern");
    if !key.is_match(&request.api_key) {
        return Err("Invalid OpenAI API key syntax".to_string());
    }
    if !request.model.is_empty() && !model.is_match(&request.model) {
        return Err("Invalid OpenAI model syntax".to_string());
    }
    let mut content = format!("OPENAI_API_KEY={}\n", request.api_key);
    if !request.model.is_empty() {
        content.push_str(&format!("OPENAI_MODEL={}\n", request.model));
    }
    #[cfg(windows)]
    {
        openai_windows::create(Path::new(&request.directory), content.as_bytes())
    }
    #[cfg(not(windows))]
    {
        let _ = content;
        Err("OpenAI configuration creation is unavailable on this platform".to_string())
    }
}

#[derive(Serialize)]
struct ConfigDocument {
    path: String,
    content: String,
}

#[derive(Serialize)]
struct ConfigWriteResult {
    path: String,
    backup_path: Option<String>,
}

#[derive(Serialize)]
struct EnvironmentStatus {
    runtime: String,
    node: Option<String>,
    npm: Option<String>,
    neurolink: Option<String>,
    wsl_distributions: Vec<String>,
    issues: HashMap<String, String>,
}

fn wsl_command(distro: &str, program: &str, args: &[&str]) -> Command {
    let mut command = Command::new("wsl.exe");
    command.arg("-d").arg(distro).arg("--").arg(program);
    command.args(args);
    command
}

fn command_output(command: &mut Command) -> Result<String, String> {
    command.env("NEUROLINK_DOTENV", "0");
    let output = command.output().map_err(|error| format!("Unable to inspect version: {error}"))?;
    if !output.status.success() {
        return Err(format!("Version inspection failed with exit status {}", output.status));
    }
    let value = String::from_utf8(output.stdout)
        .map_err(|_| "Version inspection returned invalid UTF-8".to_string())?;
    let value = value.trim();
    if !Regex::new(r"^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$").unwrap().is_match(value) {
        return Err("Version inspection returned an unrecognized version".to_string());
    }
    Ok(value.to_string())
}

fn inspect_version(command: &mut Command, program: &str, issues: &mut HashMap<String, String>) -> Option<String> {
    match command_output(command) {
        Ok(version) => Some(version),
        Err(error) => {
            issues.insert(program.to_string(), error);
            None
        }
    }
}

fn decode_wsl_distributions(bytes: &[u8]) -> Result<Vec<String>, String> {
    let text = if bytes.starts_with(&[0xff, 0xfe]) || bytes.contains(&0) {
        if bytes.len() % 2 != 0 {
            return Err("WSL distribution list contains invalid UTF-16".to_string());
        }
        let units: Vec<_> = bytes.chunks_exact(2)
            .map(|pair| u16::from_le_bytes([pair[0], pair[1]])).collect();
        String::from_utf16(&units).map_err(|_| "WSL distribution list contains invalid UTF-16".to_string())?
    } else {
        String::from_utf8(bytes.to_vec()).map_err(|_| "WSL distribution list contains invalid UTF-8".to_string())?
    };
    if text.contains('\0') {
        return Err("WSL distribution names contain unexpected NUL characters".to_string());
    }
    Ok(text.trim_start_matches('\u{feff}').lines()
        .map(str::trim).filter(|line| !line.is_empty()).map(str::to_string).collect())
}

fn inspect_environment_status(distro: Option<String>) -> EnvironmentStatus {
    let runtime = if distro.is_some() { "wsl" } else if cfg!(windows) { "windows" } else { "linux" }.to_string();
    let mut issues = HashMap::new();
    if let Err(error) = startup_profile::check_native(distro.as_deref()) {
        for program in ["node", "npm", "neurolink", "wsl"] {
            issues.insert(program.to_string(), error.clone());
        }
        return EnvironmentStatus { runtime, node: None, npm: None, neurolink: None, wsl_distributions: Vec::new(), issues };
    }
    let (node, npm, neurolink) = if let Some(distro) = distro.as_deref() {
        (
            inspect_version(&mut wsl_command(distro, "node", &["--version"]), "node", &mut issues),
            inspect_version(&mut wsl_command(distro, "npm", &["--version"]), "npm", &mut issues),
            inspect_version(&mut wsl_command(distro, "env", &["NEUROLINK_DOTENV=0", "neurolink", "--version"]), "neurolink", &mut issues),
        )
    } else if cfg!(windows) {
        (
            inspect_version(&mut Command::new("node.exe").arg("--version"), "node", &mut issues),
            inspect_version(&mut Command::new("npm.cmd").arg("--version"), "npm", &mut issues),
            inspect_version(&mut Command::new("neurolink.cmd").arg("--version"), "neurolink", &mut issues),
        )
    } else {
        (
            inspect_version(&mut Command::new("node").arg("--version"), "node", &mut issues),
            inspect_version(&mut Command::new("npm").arg("--version"), "npm", &mut issues),
            inspect_version(&mut Command::new("neurolink").arg("--version"), "neurolink", &mut issues),
        )
    };

    let mut wsl_distributions = Vec::new();
    if startup_profile::active() {
        issues.insert("wsl".into(), "WSL discovery is unavailable in an isolated native test profile".into());
    } else if cfg!(windows) {
        let result = Command::new("wsl.exe").args(["-l", "-q"]).output()
            .map_err(|error| format!("Unable to inspect WSL distributions: {error}"))
            .and_then(|output| {
                if !output.status.success() {
                    return Err(format!("WSL distribution inspection failed with exit status {}", output.status));
                }
                decode_wsl_distributions(&output.stdout)
            });
        match result {
            Ok(distributions) => wsl_distributions = distributions,
            Err(error) => { issues.insert("wsl".to_string(), error); }
        }
    }

    EnvironmentStatus {
        runtime,
        node,
        npm,
        neurolink,
        wsl_distributions,
        issues,
    }
}

fn build_npm_command(action: &str, distro: Option<&str>) -> Result<Command, String> {
    startup_profile::check_native(distro)?;
    let mut arguments = match action {
        "install" => vec!["install".to_string(), "-g".to_string(), "@juspay/neurolink".to_string()],
        "update" => vec!["update".to_string(), "-g".to_string(), "@juspay/neurolink".to_string()],
        "uninstall" => vec!["uninstall".to_string(), "-g".to_string(), "@juspay/neurolink".to_string()],
        _ => return Err("Unsupported npm action".to_string()),
    };

    if let Some(distro) = distro {
        let mut command = Command::new("wsl.exe");
        command.arg("-d").arg(distro).arg("--").arg("npm");
        command.args(arguments.drain(..));
        Ok(command)
    } else if cfg!(windows) {
        let mut command = Command::new("npm.cmd");
        command.args(arguments);
        Ok(command)
    } else {
        let mut command = Command::new("npm");
        command.args(arguments);
        Ok(command)
    }
}

#[tauri::command]
fn inspect_environment(request: EnvironmentRequest) -> EnvironmentStatus {
    inspect_environment_status(request.distro)
}

#[tauri::command]
fn manage_neurolink(request: ManageRequest) -> Result<String, String> {
    let mut command = build_npm_command(&request.action, request.distro.as_deref())?;
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    let output = command.output().map_err(|error| {
        redact(&format!("Unable to run npm: {error}"))
    })?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    let combined = format!(
        "{}{}",
        stdout,
        if stderr.is_empty() { "" } else { &stderr }
    );
    if output.status.success() {
        Ok(redact(&combined))
    } else {
        Err(redact(&format!("npm {} failed: {}", request.action, combined)))
    }
}

fn native_home() -> Option<PathBuf> {
    if cfg!(windows) {
        std::env::var_os("USERPROFILE").map(PathBuf::from)
    } else {
        std::env::var_os("HOME").map(PathBuf::from)
    }
}

fn validate_config_content(path: &str, content: &str) -> Result<(), String> {
    let lower = path.to_lowercase();
    if lower.ends_with(".json") {
        serde_json::from_str::<serde_json::Value>(content)
            .map_err(|error| redact(&format!("Invalid JSON configuration: {error}")))?;
    } else if lower.ends_with(".yaml") || lower.ends_with(".yml") {
        serde_yaml::from_str::<serde_yaml::Value>(content)
            .map_err(|error| redact(&format!("Invalid YAML configuration: {error}")))?;
    }
    Ok(())
}

fn native_config_candidates(cwd: Option<&str>) -> Vec<String> {
    let mut candidates = Vec::new();
    if let Some(home) = native_home() {
        for name in ["config.json", "proxy-config.yaml", "proxy-config.yml", "proxy-config.json"] {
            let path = home.join(".neurolink").join(name);
            if path.is_file() {
                candidates.push(path.to_string_lossy().into_owned());
            }
        }
    }
    let cwd = cwd.map(PathBuf::from).map(Ok).unwrap_or_else(std::env::current_dir);
    if let Ok(cwd) = cwd {
        for name in [".env", "neurolink.config.yaml", "neurolink.config.yml", "neurolink.config.json", ".mcp-config.json"] {
            let path = cwd.join(name);
            if path.is_file() {
                candidates.push(path.to_string_lossy().into_owned());
            }
        }
    }
    candidates
}

fn wsl_config_candidates(distro: &str, cwd: Option<&str>) -> Result<Vec<String>, String> {
    let script = r#"import glob, os
paths = []
for suffix in ('*.yaml','*.yml','*.json'):
    paths.extend(glob.glob(os.path.expanduser('~/.neurolink/*config*' + suffix)))
paths += [os.path.abspath(p) for p in ('.env','neurolink.config.yaml','neurolink.config.yml','neurolink.config.json','.mcp-config.json') if os.path.isfile(p)]
print('\n'.join(p for p in sorted(set(paths)) if os.path.isfile(p)))"#;
    let mut command = Command::new("wsl.exe");
    command.arg("-d").arg(distro);
    if let Some(cwd) = cwd { command.arg("--cd").arg(cwd); }
    command.arg("--").arg("python3").arg("-c").arg(script);
    let output = command.output().map_err(|error| format!("Unable to discover WSL configurations: {error}"))?;
    if !output.status.success() {
        return Err("WSL configuration discovery failed; check the distribution, directory and python3".to_string());
    }
    Ok(String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::to_string)
        .collect())
}

#[tauri::command]
fn list_config_files(request: ConfigRequest) -> Result<Vec<String>, String> {
    startup_profile::check_native(request.distro.as_deref())?;
    if let Some(cwd) = request.cwd.as_deref() { startup_profile::check_path(Path::new(cwd))?; }
    if let Some(distro) = request.distro.as_deref() {
        wsl_config_candidates(distro, request.cwd.as_deref())
    } else {
        Ok(native_config_candidates(request.cwd.as_deref()))
    }
}

#[tauri::command]
fn read_config(request: ConfigRequest) -> Result<ConfigDocument, String> {
    startup_profile::check_native(request.distro.as_deref())?;
    let path = request.path.clone().ok_or_else(|| "A configuration path is required".to_string())?;
    startup_profile::check_path(Path::new(&path))?;
    let content = if let Some(distro) = request.distro.as_deref() {
        let script = r#"import sys, pathlib
print(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'), end='')"#;
        let mut command = wsl_command(distro, "python3", &["-c", script, &path]);
        let output = command.output().map_err(|error| redact(&format!("Unable to read WSL configuration: {error}")))?;
        if !output.status.success() {
            return Err(redact(&String::from_utf8_lossy(&output.stderr).to_string()));
        }
        String::from_utf8_lossy(&output.stdout).to_string()
    } else {
        fs::read_to_string(&path).map_err(|error| redact(&format!("Unable to read configuration: {error}")))?
    };
    validate_config_content(&path, &content)?;
    Ok(ConfigDocument { path, content })
}

fn write_native_config_checked(target: &Path, content: &str, expected: &str) -> Result<String, String> {
    validate_config_content(&target.to_string_lossy(), content)?;
    let metadata = fs::symlink_metadata(target).map_err(|error| format!("Unable to inspect configuration: {error}"))?;
    if !metadata.file_type().is_file() {
        return Err("Configuration must be a regular file, not a symbolic link".to_string());
    }
    let original = fs::read_to_string(target).map_err(|error| format!("Unable to read configuration: {error}"))?;
    if original != expected {
        return Err("Configuration changed externally; reload before saving".to_string());
    }
    let suffix = uuid::Uuid::new_v4();
    let backup_path = target.with_extension(format!("backup-{suffix}"));
    let temp_path = target.with_extension(format!("temporary-{suffix}"));
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut backup = options.open(&backup_path).map_err(|error| format!("Unable to create configuration backup: {error}"))?;
    backup.write_all(original.as_bytes()).map_err(|error| format!("Unable to write configuration backup: {error}"))?;
    backup.sync_all().map_err(|error| format!("Unable to sync configuration backup: {error}"))?;
    let mut temp = options.open(&temp_path).map_err(|error| format!("Unable to create temporary configuration: {error}"))?;
    let result = (|| {
        temp.write_all(content.as_bytes()).map_err(|error| format!("Unable to write configuration: {error}"))?;
        temp.set_permissions(metadata.permissions()).map_err(|error| format!("Unable to preserve configuration permissions: {error}"))?;
        temp.sync_all().map_err(|error| format!("Unable to sync configuration: {error}"))?;
        drop(temp);
        if fs::read_to_string(target).map_err(|error| format!("Unable to recheck configuration: {error}"))? != expected {
            return Err("Configuration changed externally; reload before saving".to_string());
        }
        fs::rename(&temp_path, target).map_err(|error| format!("Unable to replace configuration: {error}"))
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    result?;
    Ok(backup_path.to_string_lossy().into_owned())
}

fn native_config_write_error(os: &str) -> Option<&'static str> {
    match os {
        "windows" => Some("Windows configuration writes are unavailable until ACL preservation is supported"),
        "linux" => Some("Linux configuration writes are unavailable until safe conflict handling is supported"),
        _ => Some("Configuration writes are unavailable on this platform"),
    }
}

#[tauri::command]
fn write_config(request: ConfigRequest) -> Result<ConfigWriteResult, String> {
    let path = request.path.clone().ok_or_else(|| "A configuration path is required".to_string())?;
    let content = request.content.ok_or_else(|| "Configuration content is required".to_string())?;
    validate_config_content(&path, &content)?;

    if request.distro.is_some() {
        return Err("WSL configuration writes are unavailable until safe conflict handling is supported".to_string());
    }
    if let Some(error) = native_config_write_error(std::env::consts::OS) {
        return Err(error.to_string());
    }
    let expected = request.expected_content.ok_or_else(|| "Load the configuration before saving".to_string())?;
    let backup_path = Some(write_native_config_checked(Path::new(&path), &content, &expected)?);
    Ok(ConfigWriteResult { path, backup_path })
}

fn redact(text: &str) -> String {
    let patterns = [
        (Regex::new(r"(?i)(api[_-]?key|access[_-]?token|password|secret)\s*[=:]\s*[^\s,;]+").unwrap(), "$1=[REDACTED]"),
        (Regex::new(r"\b(sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{12,})\b").unwrap(), "[REDACTED]"),
        (Regex::new(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]+\b").unwrap(), "Bearer [REDACTED]"),
        (Regex::new(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b").unwrap(), "[REDACTED]"),
    ];
    let mut output = text.to_string();
    for (pattern, replacement) in patterns {
        output = pattern.replace_all(&output, replacement).to_string();
    }
    output
}

fn build_command(request: &RunRequest) -> Result<(String, Command), String> {
    startup_profile::check_native(request.distro.as_deref())?;
    if let Some(cwd) = request.cwd.as_deref() { startup_profile::check_path(Path::new(cwd))?; }
    let executable = request.executable.clone().unwrap_or_else(|| {
        if cfg!(windows) && request.distro.is_none() {
            "neurolink.cmd".to_string()
        } else {
            "neurolink".to_string()
        }
    });
    let mut command = Command::new(&executable);

    if let Some(distro) = &request.distro {
        let mut wsl = Command::new("wsl.exe");
        wsl.arg("-d").arg(distro);
        if let Some(cwd) = &request.cwd {
            wsl.arg("--cd").arg(cwd);
        }
        wsl.arg("--").arg(&executable);
        for arg in &request.args {
            wsl.arg(arg);
        }
        return Ok(("wsl.exe".to_string(), wsl));
    }

    for arg in &request.args {
        command.arg(arg);
    }
    if let Some(cwd) = &request.cwd {
        command.current_dir(cwd);
    }
    Ok((command.get_program().to_string_lossy().into_owned(), command))
}

#[tauri::command]
fn discover_cli(request: RunRequest) -> Result<String, String> {
    let mut args = request.args.clone();
    if args.is_empty() {
        args.push("--help".to_string());
    } else if args.last().map(String::as_str) != Some("--help") {
        args.push("--help".to_string());
    }
    let help_request = RunRequest { args, ..request };
    let (executable, mut command) = build_command(&help_request)?;
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    let output = command.output().map_err(|error| {
        format!("Unable to start NeuroLink executable '{}': {error}", executable)
    })?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    if output.status.success() {
        Ok(redact(&stdout))
    } else {
        Err(redact(&format!(
            "{}{}",
            stdout,
            if stderr.is_empty() { "" } else { &stderr }
        )))
    }
}

#[tauri::command]
fn discover_providers(request: RunRequest) -> Result<String, String> {
    let request = RunRequest { args: vec!["setup".into(), "--list".into()], ..request };
    let (_, mut command) = build_command(&request)?;
    let output = command.output().map_err(|error| format!("Unable to start provider discovery: {error}"))?;
    if !output.status.success() {
        return Err(format!("Provider discovery failed with exit status {}", output.status));
    }
    String::from_utf8(output.stdout).map_err(|_| "Provider discovery returned invalid UTF-8".to_string())
}

#[tauri::command]
fn discover_models(request: RunRequest) -> Result<String, String> {
    let request = RunRequest { args: vec!["models".into(), "list".into(), "--format".into(), "json".into()], ..request };
    let (_, mut command) = build_command(&request)?;
    let output = command.output().map_err(|error| format!("Unable to start model discovery: {error}"))?;
    if !output.status.success() {
        return Err(format!("Model discovery failed with exit status {}", output.status));
    }
    String::from_utf8(output.stdout).map_err(|_| "Model discovery returned invalid UTF-8".to_string())
}

#[tauri::command]
fn discover_accounts(request: RunRequest) -> Result<String, String> {
    let request = RunRequest { args: vec!["auth".into(), "list".into(), "--format".into(), "json".into()], ..request };
    let (_, mut command) = build_command(&request)?;
    let output = command.output().map_err(|error| format!("Unable to start account discovery: {error}"))?;
    if !output.status.success() {
        return Err(format!("Account discovery failed with exit status {}", output.status));
    }
    let entries: Vec<serde_json::Value> = serde_json::from_slice(&output.stdout)
        .map_err(|_| "Unrecognized account list from NeuroLink".to_string())?;
    let mut accounts = Vec::new();
    for entry in entries {
        let key = entry.get("key").and_then(|v| v.as_str()).ok_or("Unrecognized account entry")?;
        let provider = entry.get("provider").and_then(|v| v.as_str()).ok_or("Unrecognized account entry")?;
        let status = entry.get("tokenStatus").and_then(|v| v.as_str()).ok_or("Unrecognized account entry")?;
        let label = match entry.get("label") {
            None | Some(serde_json::Value::Null) => None,
            Some(value) => Some(value.as_str().ok_or("Unrecognized account entry")?),
        };
        accounts.push(serde_json::json!({"key": key, "provider": provider, "label": label, "tokenStatus": status}));
    }
    serde_json::to_string(&accounts).map_err(|_| "Unable to serialize account list".to_string())
}

#[tauri::command]
async fn run_cli(app: tauri::AppHandle, state: State<'_, ProcessState>, request: RunRequest, session_id: String) -> Result<serde_json::Value, String> {
    uuid::Uuid::parse_str(&session_id).map_err(|_| "Invalid process session ID".to_string())?;
    let (_, mut command) = build_command(&request)?;
    let event_name = format!("neurolink-output-{session_id}");
    let mut result = start_cli_with_result(
        &state,
        &mut command,
        session_id,
        move |stream, text| {
            app.emit(&event_name, serde_json::json!({"stream":stream,"text":text}))
                .map_err(|error| error.to_string())
        },
    )?;
    result.recv().await.ok_or_else(|| "Process completion unavailable".to_string())
}

fn start_cli_with_result(
    state: &ProcessState,
    command: &mut Command,
    session_id: String,
    on_output: impl Fn(&str, &str) -> Result<(), String> + Send + Sync + 'static,
) -> Result<tauri::async_runtime::Receiver<serde_json::Value>, String> {
    let (sender, receiver) = tauri::async_runtime::channel(1);
    start_cli_process(state, command, session_id, on_output, move |result| {
        let _ = sender.blocking_send(result);
    })?;
    Ok(receiver)
}

fn start_cli_process(
    state: &ProcessState,
    command: &mut Command,
    session_id: String,
    on_output: impl Fn(&str, &str) -> Result<(), String> + Send + Sync + 'static,
    on_finished: impl FnOnce(serde_json::Value) + Send + 'static,
) -> Result<(), String> {
    command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = command.spawn().map_err(|error| {
        format!("Unable to start NeuroLink: {error}")
    })?;
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let stdin = child.stdin.take();
    state.children.lock().unwrap().insert(session_id.clone(), child);
    if let Some(stdin) = stdin {
        state.stdin.lock().unwrap().insert(session_id.clone(), Arc::new(Mutex::new(stdin)));
    }

    let children = state.children.clone();
    let stdin = state.stdin.clone();
    let cancelled = state.cancelled.clone();
    let id = session_id;
    let on_output = Arc::new(on_output);
    std::thread::spawn(move || {
        let output = on_output.clone();
        let stdout_thread = std::thread::spawn(move || {
            if let Some(stdout) = stdout {
                read_cli_stream(BufReader::new(stdout), "stdout", &*output)
            } else {
                Err("Process stdout unavailable".to_string())
            }
        });
        let stderr_thread = std::thread::spawn(move || {
            if let Some(stderr) = stderr {
                read_cli_stream(BufReader::new(stderr), "stderr", &*on_output)
            } else {
                Err("Process stderr unavailable".to_string())
            }
        });
        let status = loop {
            let result = children.lock().unwrap().get_mut(&id).map(|child| child.try_wait());
            match result {
                Some(Ok(Some(status))) => break Ok(status.code()),
                Some(Ok(None)) => std::thread::sleep(std::time::Duration::from_millis(25)),
                Some(Err(error)) => break Err(format!("Unable to wait for process: {error}")),
                None => break Err("Process state disappeared".to_string()),
            }
        };
        let output_errors: Vec<String> = [("stdout", stdout_thread.join()), ("stderr", stderr_thread.join())]
            .into_iter()
            .filter_map(|(stream, result)| match result {
                Ok(Ok(())) => None,
                Ok(Err(message)) => Some(message),
                Err(_) => Some(format!("Process {stream} reader failed")),
            })
            .collect();
        children.lock().unwrap().remove(&id);
        stdin.lock().unwrap().remove(&id);
        let was_cancelled = cancelled.lock().unwrap().remove(&id);
        let (exit_code, mut errors) = match status {
            Ok(code) => (code, Vec::new()),
            Err(message) => (None, vec![message]),
        };
        errors.extend(output_errors);
        let error = if errors.is_empty() { None } else { Some(redact(&errors.join("; "))) };
        on_finished(serde_json::json!({
            "cancelled": was_cancelled,
            "exitCode": exit_code,
            "error": error,
        }));
    });

    Ok(())
}

fn read_cli_stream(
    mut reader: impl BufRead,
    stream: &str,
    output: &impl Fn(&str, &str) -> Result<(), String>,
) -> Result<(), String> {
    let mut buffer = Vec::new();
    let mut failure = None;
    loop {
        buffer.clear();
        match reader.read_until(b'\n', &mut buffer) {
            Ok(0) => break,
            Ok(_) => {
                if buffer.last() == Some(&b'\n') {
                    buffer.pop();
                    if buffer.last() == Some(&b'\r') { buffer.pop(); }
                }
                match std::str::from_utf8(&buffer) {
                    Ok(line) => {
                        if let Err(error) = output(stream, &redact(line)) {
                            failure.get_or_insert_with(|| format!("Unable to emit process {stream}: {}", redact(&error)));
                        }
                    }
                    Err(_) => { failure.get_or_insert_with(|| format!("Process {stream} returned invalid UTF-8")); }
                }
            }
            Err(error) => {
                failure.get_or_insert_with(|| format!("Unable to read process {stream}: {}", redact(&error.to_string())));
                break;
            }
        }
    }
    failure.map_or(Ok(()), Err)
}

#[tauri::command]
fn cancel_cli(state: State<'_, ProcessState>, session_id: String) -> Result<bool, String> {
    cancel_cli_process(&state, &session_id)
}

fn cancel_cli_process(state: &ProcessState, session_id: &str) -> Result<bool, String> {
    let mut children = state.children.lock().map_err(|_| "Process state unavailable")?;
    if let Some(child) = children.get_mut(session_id) {
        child.kill().map_err(|error| format!("Unable to cancel process: {error}"))?;
        state.cancelled.lock().map_err(|_| "Process state unavailable")?.insert(session_id.to_string());
        state.stdin.lock().unwrap().remove(session_id);
        Ok(true)
    } else {
        Ok(false)
    }
}

#[tauri::command]
async fn send_cli_input(
    state: State<'_, ProcessState>,
    session_id: String,
    input: String,
) -> Result<bool, String> {
    let stdin = state.stdin.clone();
    tauri::async_runtime::spawn_blocking(move || send_cli_input_to(&stdin, &session_id, &input))
        .await
        .map_err(|_| "Process input worker failed".to_string())?
}

fn send_cli_input_to<W: Write>(
    stdin: &Mutex<HashMap<String, Arc<Mutex<W>>>>,
    session_id: &str,
    input: &str,
) -> Result<bool, String> {
    let process_stdin = stdin.lock().map_err(|_| "Process input unavailable")?
        .get(session_id)
        .cloned()
        .ok_or_else(|| "No active process input".to_string())?;
    let mut process_stdin = process_stdin.try_lock().map_err(|_| "Process input is busy or unavailable")?;
    writeln!(process_stdin, "{input}")
        .map_err(|error| redact(&format!("Unable to send process input: {error}")))?;
    process_stdin
        .flush()
        .map_err(|error| redact(&format!("Unable to flush process input: {error}")))?;
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let profile = startup_profile::prepare().expect("Cannot initialize isolated native test profile");
    let mut context = tauri::generate_context!();
    if let Some(profile) = profile {
        context.config_mut().app.app_directories_override =
            Some(tauri::utils::config::AppDirectoriesOverride::Root(profile.join("app")));
        for window in &mut context.config_mut().app.windows {
            window.data_directory = None;
            window.title.push_str(" [isolated test]");
        }
    }
    tauri::Builder::default()
        .manage(ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        })
        .invoke_handler(tauri::generate_handler![
            discover_cli,
            discover_providers,
            discover_models,
            discover_accounts,
            run_cli,
            cancel_cli,
            send_cli_input,
            inspect_environment,
            manage_neurolink,
            list_config_files,
            read_config,
            write_config,
            create_openai_env
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(context)
        .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
    use super::{
        build_command, build_npm_command, cancel_cli_process, command_output,
        decode_wsl_distributions, discover_cli, inspect_version, redact,
        read_cli_stream, send_cli_input_to, start_cli_process, start_cli_with_result, validate_config_content, write_native_config_checked, ProcessState,
        RunRequest,
    };
    use std::collections::{HashMap, HashSet};
    use std::io::Write;
    use std::process::Command;
    use std::sync::{mpsc, Arc, Barrier, Mutex};
    use std::time::Duration;

    const TEST_KEY: &str = concat!("sk-", "abcdefghijklmnopqrst");

    enum ProcessEvent {
        Output(String, String),
        Finished(serde_json::Value),
    }

    // The test executable doubles as an isolated, cross-platform fake CLI.
    #[test]
    fn process_fixture() {
        let Ok(mode) = std::env::var("NEUROLINK_TEST_PROCESS_MODE") else {
            return;
        };
        match mode.as_str() {
            "immediate" => {
                writeln!(std::io::stdout(), "\nIMMEDIATE_STDOUT").unwrap();
                writeln!(std::io::stderr(), "IMMEDIATE_STDERR").unwrap();
            }
            "large" => {
                let barrier = Arc::new(Barrier::new(2));
                let writers: Vec<_> = ["stdout", "stderr"].into_iter().map(|stream| {
                    let barrier = barrier.clone();
                    std::thread::spawn(move || {
                        let mut output: Box<dyn Write> = if stream == "stdout" {
                            Box::new(std::io::stdout())
                        } else {
                            Box::new(std::io::stderr())
                        };
                        writeln!(output).unwrap();
                        barrier.wait();
                        for index in 0..32 {
                            writeln!(output, "{stream}:{index}:{}", "x".repeat(4096)).unwrap();
                        }
                        output.flush().unwrap();
                    })
                }).collect();
                for writer in writers { writer.join().unwrap(); }
            }
            "failure" => {
                writeln!(std::io::stderr(), "SYNTHETIC_FAILURE").unwrap();
                std::process::exit(7);
            }
            "invalid-utf8" => {
                std::io::stdout().write_all(&[0xff, b'\n']).unwrap();
            }
            "cancel" => {
                writeln!(std::io::stdout(), "\nSYNTHETIC_READY").unwrap();
                std::io::stdout().flush().unwrap();
                std::thread::sleep(Duration::from_secs(30));
            }
            "tree-parent" => {
                let _descendant = Command::new(std::env::current_exe().unwrap())
                    .args(["--exact", "tests::process_fixture", "--nocapture"])
                    .env("NEUROLINK_TEST_PROCESS_MODE", "tree-descendant")
                    .spawn().unwrap();
                writeln!(std::io::stdout(), "\nTREE_PARENT_READY").unwrap();
                std::io::stdout().flush().unwrap();
                std::thread::sleep(Duration::from_secs(4));
            }
            "tree-descendant" => {
                writeln!(std::io::stdout(), "\nTREE_DESCENDANT_READY").unwrap();
                std::io::stdout().flush().unwrap();
                std::thread::sleep(Duration::from_secs(3));
                std::fs::write("descendant-survived", b"synthetic").unwrap();
            }
            "tree-sentinel" => std::thread::sleep(Duration::from_secs(4)),
            _ => panic!("Unknown synthetic process mode"),
        }
    }

    fn version_fixture(mode: &str) -> Command {
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", mode);
        command
    }

    #[test]
    fn environment_probe_reports_child_failure_without_exposing_output() {
        let mut issues = HashMap::new();
        assert_eq!(inspect_version(&mut version_fixture("failure"), "neurolink", &mut issues), None);
        let error = issues.get("neurolink").unwrap();
        assert!(error.contains("7"));
        assert!(!error.contains("SYNTHETIC_FAILURE"));
    }

    #[test]
    fn environment_probe_accepts_version_but_rejects_invalid_output() {
        let mut command = Command::new(if cfg!(windows) { "node.exe" } else { "node" });
        command.args(["-e", "process.stdout.write('v13.20.6')"]).env_remove("NODE_OPTIONS");
        assert_eq!(command_output(&mut command).unwrap(), "v13.20.6");
        assert!(command_output(&mut version_fixture("immediate")).unwrap_err().contains("unrecognized version"));
        assert!(command_output(&mut version_fixture("invalid-utf8")).unwrap_err().contains("invalid UTF-8"));
    }

    #[test]
    fn environment_decodes_wsl_names_without_nul_characters() {
        let text = "Ubuntu-24.04\r\nDebian\r\n";
        let bytes: Vec<_> = text.encode_utf16().flat_map(u16::to_le_bytes).collect();
        let expected = vec!["Ubuntu-24.04".to_string(), "Debian".to_string()];
        assert_eq!(decode_wsl_distributions(&bytes).unwrap(), expected);
        assert_eq!(decode_wsl_distributions(&[&[0xff, 0xfe][..], bytes.as_slice()].concat()).unwrap(), expected);
        assert_eq!(decode_wsl_distributions(text.as_bytes()).unwrap(), expected);
    }

    #[test]
    fn environment_rejects_malformed_distribution_output() {
        for bytes in [vec![0xff, 0xfe, 0], vec![0xff, 0xfe, 0, 0xd8], vec![0xff], vec![0, 0]] {
            assert!(decode_wsl_distributions(&bytes).is_err());
        }
    }

    #[test]
    #[cfg(windows)]
    #[ignore = "known limitation: Windows descendants are not terminated on cancellation"]
    fn cancellation_closes_descendant_pipes_without_touching_unrelated_process() {
        let directory = std::env::temp_dir().join(format!("neurolink-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let mut sentinel_command = Command::new(std::env::current_exe().unwrap());
        sentinel_command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "tree-sentinel")
            .current_dir(&directory)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());
        for key in ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP"] {
            sentinel_command.env(key, &directory);
        }
        let mut sentinel = sentinel_command.spawn().unwrap();
        let state = ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        };
        let id = uuid::Uuid::new_v4().to_string();
        let (sender, receiver) = mpsc::channel();
        let output_sender = sender.clone();
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "tree-parent")
            .current_dir(&directory);
        for key in ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP"] {
            command.env(key, &directory);
        }
        start_cli_process(&state, &mut command, id.clone(),
            move |stream, text| output_sender.send(ProcessEvent::Output(stream.into(), text.into())).map_err(|error| error.to_string()),
            move |result| { let _ = sender.send(ProcessEvent::Finished(result)); },
        ).unwrap();
        let mut parent_ready = false;
        let mut descendant_ready = false;
        while !parent_ready || !descendant_ready {
            match receiver.recv_timeout(Duration::from_secs(3)).unwrap() {
                ProcessEvent::Output(_, text) if text == "TREE_PARENT_READY" => parent_ready = true,
                ProcessEvent::Output(_, text) if text == "TREE_DESCENDANT_READY" => descendant_ready = true,
                ProcessEvent::Output(_, _) => {}
                ProcessEvent::Finished(_) => panic!("tree exited before readiness"),
            }
        }
        assert!(cancel_cli_process(&state, &id).unwrap());
        let unrelated_alive = sentinel.try_wait().unwrap().is_none();
        let deadline = std::time::Instant::now() + Duration::from_secs(1);
        let mut timely = false;
        let mut finished = false;
        while !finished {
            match receiver.recv_timeout(Duration::from_secs(8)).unwrap() {
                ProcessEvent::Output(_, _) => {}
                ProcessEvent::Finished(_) => {
                    timely = std::time::Instant::now() < deadline;
                    finished = true;
                }
            }
        }
        assert!(sentinel.wait().unwrap().success());
        let descendant_survived = directory.join("descendant-survived").exists();
        if descendant_survived {
            std::fs::remove_file(directory.join("descendant-survived")).unwrap();
        }
        std::fs::remove_dir(&directory).unwrap();
        assert!(unrelated_alive, "unrelated synthetic process was terminated");
        assert!(timely && !descendant_survived,
            "cancellation incomplete: timely completion={timely}, descendant survived={descendant_survived}");
    }

    fn start_fixture(mode: &str) -> (ProcessState, String, mpsc::Receiver<ProcessEvent>) {
        let state = ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        };
        let id = uuid::Uuid::new_v4().to_string();
        let (sender, receiver) = mpsc::channel();
        let output_sender = sender.clone();
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", mode);
        start_cli_process(
            &state,
            &mut command,
            id.clone(),
            move |stream, text| {
                output_sender.send(ProcessEvent::Output(stream.into(), text.into())).map_err(|error| error.to_string())
            },
            move |result| { sender.send(ProcessEvent::Finished(result)).unwrap(); },
        ).unwrap();
        (state, id, receiver)
    }

    fn collect_process(receiver: &mpsc::Receiver<ProcessEvent>) -> (Vec<(String, String)>, serde_json::Value) {
        let mut output = Vec::new();
        loop {
            match receiver.recv_timeout(Duration::from_secs(60)).expect("synthetic process timed out") {
                ProcessEvent::Output(stream, text) => output.push((stream, text)),
                ProcessEvent::Finished(result) => return (output, result),
            }
        }
    }

    #[test]
    fn stream_read_failure_is_reported() {
        struct BrokenReader;
        impl std::io::Read for BrokenReader {
            fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> {
                Err(std::io::Error::other("synthetic read failure"))
            }
        }
        let result = read_cli_stream(std::io::BufReader::new(BrokenReader), "stdout", &|_, _| Ok(()));
        assert!(result.unwrap_err().contains("stdout"));
    }

    #[test]
    fn stream_emission_failure_is_reported_without_stopping_drain() {
        let calls = std::sync::atomic::AtomicUsize::new(0);
        let result = read_cli_stream(std::io::BufReader::new("one\ntwo\n".as_bytes()), "stderr", &|_, _| {
            if calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst) == 0 {
                Err("synthetic emission failure".to_string())
            } else {
                Ok(())
            }
        });
        assert!(result.unwrap_err().contains("stderr"));
        assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 2);
    }

    #[test]
    fn blocked_input_does_not_lock_other_sessions_or_registry_cleanup() {
        struct TestWriter {
            started: Option<mpsc::Sender<()>>,
            release: Option<mpsc::Receiver<()>>,
        }
        impl Write for TestWriter {
            fn write(&mut self, data: &[u8]) -> std::io::Result<usize> {
                if let Some(started) = self.started.take() { started.send(()).unwrap(); }
                if let Some(release) = self.release.take() { release.recv().unwrap(); }
                Ok(data.len())
            }
            fn flush(&mut self) -> std::io::Result<()> { Ok(()) }
        }
        let (started_tx, started_rx) = mpsc::channel();
        let (release_tx, release_rx) = mpsc::channel();
        let registry = Arc::new(Mutex::new(HashMap::from([
            ("blocked".to_string(), Arc::new(Mutex::new(TestWriter { started: Some(started_tx), release: Some(release_rx) }))),
            ("other".to_string(), Arc::new(Mutex::new(TestWriter { started: None, release: None }))),
        ])));
        let blocked_registry = registry.clone();
        let blocked = std::thread::spawn(move || send_cli_input_to(&blocked_registry, "blocked", "synthetic input"));
        started_rx.recv_timeout(Duration::from_secs(5)).unwrap();
        let (other_tx, other_rx) = mpsc::channel();
        let other_registry = registry.clone();
        let other = std::thread::spawn(move || {
            let result = send_cli_input_to(&other_registry, "other", "other input");
            let busy = send_cli_input_to(&other_registry, "blocked", "second input");
            let removed = other_registry.lock().unwrap().remove("blocked").is_some();
            other_tx.send((result, busy, removed)).unwrap();
        });
        let independent = other_rx.recv_timeout(Duration::from_secs(2));
        release_tx.send(()).unwrap();
        blocked.join().unwrap().unwrap();
        other.join().unwrap();
        let (result, busy, removed) = independent.expect("blocked input held the global registry lock");
        assert!(result.unwrap());
        assert!(busy.unwrap_err().contains("busy"));
        assert!(removed);
    }

    #[test]
    fn process_immediate_output_precedes_completion() {
        let (_state, _id, receiver) = start_fixture("immediate");
        let (output, result) = collect_process(&receiver);
        assert!(output.contains(&("stdout".into(), "IMMEDIATE_STDOUT".into())));
        assert!(output.contains(&("stderr".into(), "IMMEDIATE_STDERR".into())));
        assert_eq!(result, serde_json::json!({"cancelled":false,"exitCode":0,"error":null}));
    }

    #[test]
    fn process_drains_large_simultaneous_streams() {
        let (_state, _id, receiver) = start_fixture("large");
        let (output, result) = collect_process(&receiver);
        for stream in ["stdout", "stderr"] {
            let actual: Vec<_> = output.iter().filter(|(source, text)| source == stream && text.starts_with(&format!("{stream}:"))).map(|(_, text)| text.clone()).collect();
            let expected: Vec<_> = (0..32).map(|index| format!("{stream}:{index}:{}", "x".repeat(4096))).collect();
            assert_eq!(actual, expected);
        }
        assert_eq!(result, serde_json::json!({"cancelled":false,"exitCode":0,"error":null}));
    }

    #[test]
    fn process_reports_nonzero_exit() {
        let (_state, _id, receiver) = start_fixture("failure");
        let (output, result) = collect_process(&receiver);
        assert!(output.contains(&("stderr".into(), "SYNTHETIC_FAILURE".into())));
        assert_eq!(result, serde_json::json!({"cancelled":false,"exitCode":7,"error":null}));
    }

    #[test]
    fn process_reports_invalid_output_instead_of_success() {
        let (_state, _id, receiver) = start_fixture("invalid-utf8");
        let (_, result) = collect_process(&receiver);
        assert_eq!(result["exitCode"], 0);
        assert!(result["error"].as_str().unwrap().contains("stdout"));
    }

    #[test]
    fn process_reports_output_delivery_failure() {
        let state = ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        };
        let (sender, receiver) = mpsc::channel();
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "immediate");
        start_cli_process(
            &state,
            &mut command,
            uuid::Uuid::new_v4().to_string(),
            |_, _| Err("synthetic delivery error".into()),
            move |result| { sender.send(result).unwrap(); },
        ).unwrap();
        let result = receiver.recv_timeout(Duration::from_secs(60)).unwrap();
        assert_eq!(result["exitCode"], 0);
        assert!(result["error"].as_str().unwrap().contains("emit process"));
    }

    #[test]
    fn completion_response_is_available_without_a_finished_event() {
        let state = ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        };
        let output = Arc::new(Mutex::new(Vec::new()));
        let captured = output.clone();
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "immediate");
        let mut receiver = start_cli_with_result(
            &state, &mut command, uuid::Uuid::new_v4().to_string(),
            move |stream, text| {
                captured.lock().unwrap().push((stream.to_string(), text.to_string()));
                Ok(())
            },
        ).unwrap();
        assert_eq!(receiver.blocking_recv().unwrap(), serde_json::json!({"cancelled":false,"exitCode":0,"error":null}));
        let output = output.lock().unwrap();
        assert!(output.contains(&("stdout".into(), "IMMEDIATE_STDOUT".into())));
        assert!(output.contains(&("stderr".into(), "IMMEDIATE_STDERR".into())));
        assert!(state.children.lock().unwrap().is_empty());
    }

    #[test]
    fn completion_response_preserves_delivery_errors() {
        let state = ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        };
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "immediate");
        let mut receiver = start_cli_with_result(
            &state, &mut command, uuid::Uuid::new_v4().to_string(),
            |_, _| Err("synthetic delivery error".into()),
        ).unwrap();
        let result = receiver.blocking_recv().unwrap();
        assert_eq!(result["exitCode"], 0);
        assert!(result["error"].as_str().unwrap().contains("emit process"));
    }

    #[test]
    fn completion_response_preserves_nonzero_exit_and_cancellation() {
        let state = ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
            cancelled: Arc::new(Mutex::new(HashSet::new())),
        };
        let mut failure = Command::new(std::env::current_exe().unwrap());
        failure.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "failure");
        let mut receiver = start_cli_with_result(
            &state, &mut failure, uuid::Uuid::new_v4().to_string(), |_, _| Ok(()),
        ).unwrap();
        assert_eq!(receiver.blocking_recv().unwrap(), serde_json::json!({"cancelled":false,"exitCode":7,"error":null}));

        let id = uuid::Uuid::new_v4().to_string();
        let (ready_sender, ready_receiver) = mpsc::channel();
        let mut child = Command::new(std::env::current_exe().unwrap());
        child.args(["--exact", "tests::process_fixture", "--nocapture"])
            .env("NEUROLINK_TEST_PROCESS_MODE", "cancel");
        let mut receiver = start_cli_with_result(&state, &mut child, id.clone(), move |_, text| {
            if text == "SYNTHETIC_READY" { let _ = ready_sender.send(()); }
            Ok(())
        }).unwrap();
        ready_receiver.recv_timeout(Duration::from_secs(15)).expect("child did not become ready");
        assert!(cancel_cli_process(&state, &id).unwrap());
        let result = receiver.blocking_recv().unwrap();
        assert_eq!(result["cancelled"], true);
        assert_ne!(result["exitCode"], 0);
        assert_eq!(result["error"], serde_json::Value::Null);
    }

    #[test]
    fn process_cancellation_stops_child_and_cleans_state() {
        let (state, id, receiver) = start_fixture("cancel");
        loop {
            match receiver.recv_timeout(Duration::from_secs(15)).expect("child did not become ready") {
                ProcessEvent::Output(stream, text) if stream == "stdout" && text == "SYNTHETIC_READY" => break,
                ProcessEvent::Output(_, _) => {},
                ProcessEvent::Finished(_) => panic!("child exited before cancellation"),
            }
        }
        assert!(cancel_cli_process(&state, &id).unwrap());
        let (_, result) = collect_process(&receiver);
        assert_eq!(result["cancelled"], true);
        assert_ne!(result["exitCode"], 0);
        assert_eq!(result["error"], serde_json::Value::Null);
        assert!(!state.children.lock().unwrap().contains_key(&id));
        assert!(!state.stdin.lock().unwrap().contains_key(&id));
        assert!(!state.cancelled.lock().unwrap().contains(&id));
        assert!(!cancel_cli_process(&state, &id).unwrap());
    }

    #[test]
    fn redacts_assignments_and_token_shapes() {
        let input = "OPENAI_API_KEY=sk-abcdefghijklmnop --password secret Bearer abc123def";
        let result = redact(input);
        assert!(!result.contains("sk-abcdefghijklmnop"));
        assert!(!result.contains("abc123def"));
        assert!(result.contains("[REDACTED]"));
    }

    #[test]
    fn builds_shell_free_wsl_command_with_explicit_cwd() {
        let request = RunRequest {
            executable: Some("neurolink".to_string()),
            args: vec!["generate".to_string(), "Hello world".to_string()],
            cwd: Some("/workspace".to_string()),
            distro: Some("Ubuntu".to_string()),
        };
        let (program, command) = build_command(&request).unwrap();
        let args: Vec<String> = command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect();

        assert_eq!(program, "wsl.exe");
        assert_eq!(
            args,
            vec![
                "-d",
                "Ubuntu",
                "--cd",
                "/workspace",
                "--",
                "neurolink",
                "generate",
                "Hello world",
            ]
        );
    }

    #[test]
    fn uses_linux_executable_by_default_for_wsl() {
        let request = RunRequest {
            executable: None,
            args: vec!["--version".to_string()],
            cwd: None,
            distro: Some("Ubuntu".to_string()),
        };
        let (_, command) = build_command(&request).unwrap();
        let args: Vec<String> = command.get_args()
            .map(|arg| arg.to_string_lossy().into_owned()).collect();
        assert_eq!(args, vec!["-d", "Ubuntu", "--", "neurolink", "--version"]);
    }

    #[test]
    fn reports_missing_executable_clearly() {
        let request = RunRequest {
            executable: Some("__neurolink_missing_for_test__".to_string()),
            args: vec![],
            cwd: None,
            distro: None,
        };
        let error = discover_cli(request).expect_err("missing executable must fail");

        assert!(error.contains("Unable to start NeuroLink executable"));
    }

    #[test]
    fn builds_wsl_npm_install_argument_array() {
        let command = build_npm_command("install", Some("Ubuntu")).unwrap();
        let program = command.get_program().to_string_lossy().into_owned();
        let args: Vec<String> = command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect();

        assert_eq!(program, "wsl.exe");
        assert_eq!(
            args,
            vec![
                "-d",
                "Ubuntu",
                "--",
                "npm",
                "install",
                "-g",
                "@juspay/neurolink",
            ]
        );
    }

    #[test]
    fn rejects_invalid_json_before_config_write() {
        let error = validate_config_content("/tmp/neuro.json", "{not json").unwrap_err();
        assert!(error.contains("Invalid JSON configuration"));
    }

    #[test]
    fn discovers_project_mcp_configuration_without_changing_it() {
        let directory = std::env::temp_dir().join(format!("neurolink-mcp-discovery-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let target = directory.join(".mcp-config.json");
        let content = r#"{"mcpServers":{"synthetic":{"command":"never-execute"}}}"#;
        std::fs::write(&target, content).unwrap();
        let candidates = super::native_config_candidates(Some(directory.to_str().unwrap()));
        assert!(candidates.iter().any(|path| std::path::Path::new(path) == target), "Project MCP file was not discovered");
        assert_eq!(std::fs::read_to_string(&target).unwrap(), content);
        std::fs::remove_file(&target).unwrap();
        std::fs::remove_dir(&directory).unwrap();
    }

    #[test]
    fn rejects_invalid_yaml_before_config_write() {
        let error = validate_config_content("/tmp/neuro.yaml", "accounts: [").unwrap_err();
        assert!(error.contains("Invalid YAML configuration"));
    }

    #[cfg(windows)]
    #[test]
    fn openai_create_is_private_create_only_and_preserves_collision() {
        let directory = std::env::temp_dir().join(format!("neurolink-openai-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let system_root = std::env::var_os("SystemRoot").unwrap();
        let icacls = std::path::PathBuf::from(&system_root).join("System32").join("icacls.exe");
        let acl_setup = Command::new(icacls)
            .arg(&directory).args(["/grant", "*S-1-1-0:(OI)(CI)R"])
            .env_clear().env("SystemRoot", &system_root).output().unwrap();
        assert!(acl_setup.status.success(), "Synthetic inherited ACL setup failed");
        let key = "sk-abcdefghijklmnopqrst";
        let request = || super::OpenAIRequest {
            directory: directory.to_string_lossy().into_owned(),
            api_key: String::from(key),
            model: "synthetic-model".to_string(),
            distro: None,
        };
        super::create_openai_env(request()).unwrap();
        let target = directory.join(".env");
        let original = format!("OPENAI_API_KEY={key}\nOPENAI_MODEL=synthetic-model\n");
        assert_eq!(std::fs::read_to_string(&target).unwrap(), original);
        let powershell = std::path::PathBuf::from(&system_root)
            .join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe");
        let acl_check = r#"
            $ErrorActionPreference = 'Stop'
            $acl = Get-Acl -LiteralPath $env:TEST_TARGET
            $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
            $owner = ([System.Security.Principal.NTAccount]::new($acl.Owner)).Translate(
                [System.Security.Principal.SecurityIdentifier]).Value
            if (-not $acl.AreAccessRulesProtected -or $owner -ne $user) { exit 1 }
            $rules = @($acl.Access)
            if ($rules.Count -ne 2) { exit 2 }
            $sids = @($rules | ForEach-Object {
                if ($_.IsInherited -or $_.AccessControlType -ne 'Allow') { exit 3 }
                $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
            })
            if ($sids -notcontains $user -or $sids -notcontains 'S-1-5-18') { exit 4 }
        "#;
        let acl = Command::new(powershell)
            .args(["-NoProfile", "-NonInteractive", "-Command", acl_check])
            .env_clear().env("SystemRoot", system_root).env("TEST_TARGET", &target)
            .output().unwrap();
        assert!(acl.status.success(), "Synthetic ACL verification failed: {}", String::from_utf8_lossy(&acl.stderr));
        assert!(super::create_openai_env(request()).is_err());
        assert_eq!(std::fs::read_to_string(&target).unwrap(), original);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_file(&target).unwrap();
        std::fs::create_dir(&target).unwrap();
        assert!(super::create_openai_env(request()).is_err());
        assert!(target.is_dir());
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_dir(target).unwrap();
        std::fs::remove_dir(directory).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn openai_create_concurrent_requests_have_one_winner() {
        let directory = std::env::temp_dir().join(format!("neurolink-openai-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let barrier = Arc::new(Barrier::new(2));
        let threads: Vec<_> = (0..2).map(|index| {
            let directory = directory.clone();
            let barrier = barrier.clone();
            std::thread::spawn(move || {
                barrier.wait();
                super::create_openai_env(super::OpenAIRequest {
                    directory: directory.to_string_lossy().into_owned(),
                    api_key: String::from(TEST_KEY),
                    model: format!("model-{index}"),
                    distro: None,
                })
            })
        }).collect();
        let successes = threads.into_iter().map(|thread| thread.join().unwrap())
            .filter(Result::is_ok).count();
        assert_eq!(successes, 1);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        let content = std::fs::read_to_string(directory.join(".env")).unwrap();
        assert!(content.ends_with("OPENAI_MODEL=model-0\n") || content.ends_with("OPENAI_MODEL=model-1\n"));
        std::fs::remove_file(directory.join(".env")).unwrap();
        std::fs::remove_dir(directory).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn openai_create_refuses_denied_directory_without_artifacts() {
        let directory = std::env::temp_dir().join(format!("neurolink-openai-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let system_root = std::env::var_os("SystemRoot").unwrap();
        let powershell = std::path::PathBuf::from(&system_root)
            .join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe");
        let deny = r#"
            $ErrorActionPreference = 'Stop'
            $acl = Get-Acl -LiteralPath $env:TEST_TARGET
            $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
            $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
                $user, 'CreateFiles', 'None', 'None', 'Deny')
            $acl.AddAccessRule($rule)
            Set-Acl -LiteralPath $env:TEST_TARGET -AclObject $acl
        "#;
        let setup = Command::new(powershell)
            .args(["-NoProfile", "-NonInteractive", "-Command", deny])
            .env_clear().env("SystemRoot", system_root).env("TEST_TARGET", &directory)
            .output().unwrap();
        assert!(setup.status.success(), "Synthetic permission setup failed");
        let result = super::create_openai_env(super::OpenAIRequest {
            directory: directory.to_string_lossy().into_owned(),
            api_key: String::from(TEST_KEY),
            model: String::new(),
            distro: None,
        });
        assert!(result.is_err());
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 0);
        std::fs::remove_dir(directory).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn openai_create_refuses_junction_target_without_creating_any_files() {
        let directory = std::env::temp_dir().join(format!("neurolink-openai-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let real = directory.join("real");
        let junction = directory.join("junction");
        std::fs::create_dir(&real).unwrap();
        let system_root = std::env::var_os("SystemRoot").unwrap();
        let powershell = std::path::PathBuf::from(&system_root)
            .join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe");
        let result = Command::new(powershell)
            .args(["-NoProfile", "-NonInteractive", "-Command",
                "New-Item -ItemType Junction -Path $env:TEST_LINK -Target $env:TEST_REAL -ErrorAction Stop | Out-Null"])
            .env_clear().env("SystemRoot", system_root)
            .env("TEST_LINK", &junction).env("TEST_REAL", &real).output().unwrap();
        assert!(result.status.success(), "Synthetic junction setup failed");
        let result = super::create_openai_env(super::OpenAIRequest {
            directory: junction.to_string_lossy().into_owned(),
            api_key: String::from(TEST_KEY),
            model: String::new(),
            distro: None,
        });
        assert!(result.is_err());
        assert_eq!(std::fs::read_dir(&real).unwrap().count(), 0);
        std::fs::remove_dir(junction).unwrap();
        let target = directory.join(".env");
        let result = Command::new(std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap())
            .join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe"))
            .args(["-NoProfile", "-NonInteractive", "-Command",
                "New-Item -ItemType Junction -Path $env:TEST_LINK -Target $env:TEST_REAL -ErrorAction Stop | Out-Null"])
            .env_clear().env("SystemRoot", std::env::var_os("SystemRoot").unwrap())
            .env("TEST_LINK", &target).env("TEST_REAL", &real).output().unwrap();
        assert!(result.status.success(), "Synthetic junction setup failed");
        assert!(super::create_openai_env(super::OpenAIRequest {
            directory: directory.to_string_lossy().into_owned(),
            api_key: String::from(TEST_KEY),
            model: String::new(),
            distro: None,
        }).is_err());
        assert_eq!(std::fs::read_dir(&real).unwrap().count(), 0);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 2);
        std::fs::remove_dir(target).unwrap();
        std::fs::remove_dir(real).unwrap();
        std::fs::remove_dir(directory).unwrap();
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "requires an explicitly supplied local NeuroLink 13.20.6 installation and Node executable"]
    fn openai_create_is_read_by_fresh_neurolink_processes() {
        let package = std::path::PathBuf::from(std::env::var_os("NEUROLINK_TEST_PACKAGE").unwrap());
        let node = std::path::PathBuf::from(std::env::var_os("NEUROLINK_TEST_NODE").unwrap());
        let manifest: serde_json::Value = serde_json::from_slice(
            &std::fs::read(package.join("package.json")).unwrap(),
        ).unwrap();
        assert_eq!(manifest["version"], "13.20.6");
        let directory = std::env::temp_dir().join(format!("neurolink-openai-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let project = directory.join("project");
        let home = directory.join("home");
        std::fs::create_dir(&project).unwrap();
        std::fs::create_dir(&home).unwrap();
        let preload = directory.join("network-block.cjs");
        std::fs::write(&preload, r#"
            const fail = () => { throw new Error('network blocked in synthetic test') }
            require('node:net').Socket.prototype.connect = fail
            require('node:dgram').Socket.prototype.send = fail
            globalThis.fetch = fail
        "#).unwrap();
        super::create_openai_env(super::OpenAIRequest {
            directory: project.to_string_lossy().into_owned(),
            api_key: String::from(TEST_KEY),
            model: "synthetic-model".to_string(),
            distro: None,
        }).unwrap();
        for _ in 0..2 {
            let output = Command::new(&node)
                .arg("--require").arg(&preload)
                .arg(package.join("dist").join("cli").join("index.js"))
                .args(["setup", "openai", "--check"])
                .env_clear()
                .env("SystemRoot", std::env::var_os("SystemRoot").unwrap())
                .env("HOME", &home).env("USERPROFILE", &home)
                .env("APPDATA", &home).env("LOCALAPPDATA", &home)
                .env("TEMP", &directory).env("TMP", &directory)
                .current_dir(&project).output().unwrap();
            let stdout = String::from_utf8_lossy(&output.stdout);
            assert!(output.status.success(), "Synthetic NeuroLink check failed");
            assert!(stdout.contains("OpenAI setup complete"));
            assert!(stdout.contains("synthetic-model"));
            assert!(!stdout.contains("sk-abcdefghijklmnopqrst"));
        }
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn openai_create_rejects_bad_input_and_wsl_without_artifacts() {
        let directory = std::env::temp_dir().join(format!("neurolink-openai-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        for (api_key, model, distro) in [
            ("sk-invalid", "", None),
            ("sk-abcdefghijklmnopqrst", "bad\ninjection", None),
            ("sk-abcdefghijklmnopqrst", "", Some("synthetic-wsl".to_string())),
        ] {
            let result = super::create_openai_env(super::OpenAIRequest {
                directory: directory.to_string_lossy().into_owned(),
                api_key: String::from(api_key),
                model: model.to_string(),
                distro,
            });
            let error = result.unwrap_err();
            assert!(!error.contains(api_key));
            assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 0);
        }
        std::fs::remove_dir(directory).unwrap();
    }

    #[test]
    fn refuses_wsl_config_writes_without_touching_native_files() {
        let directory = std::env::temp_dir().join(format!("neurolink-gui-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let path = directory.join("config.json");
        let original = "{\"synthetic_secret\":\"original\"}";
        std::fs::write(&path, original).unwrap();

        let result = super::write_config(super::ConfigRequest {
            path: Some(path.to_string_lossy().into_owned()),
            distro: Some("synthetic-test-distribution".to_string()),
            content: Some("{\"synthetic_secret\":\"replacement\"}".to_string()),
            expected_content: Some(original.to_string()),
            cwd: None,
        });

        assert!(result.err().unwrap().contains("WSL configuration writes are unavailable"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), original);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn refuses_windows_config_writes_without_creating_secret_backups() {
        let directory = std::env::temp_dir().join(format!("neurolink-gui-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let path = directory.join("config.json");
        let original = "{\"synthetic_secret\":\"original\"}";
        std::fs::write(&path, original).unwrap();

        let result = super::write_config(super::ConfigRequest {
            path: Some(path.to_string_lossy().into_owned()),
            distro: None,
            content: Some("{\"synthetic_secret\":\"replacement\"}".to_string()),
            expected_content: Some(original.to_string()),
            cwd: None,
        });

        assert!(result.err().unwrap().contains("Windows configuration writes are unavailable"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), original);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn native_config_write_policy_refuses_linux_and_windows() {
        assert!(super::native_config_write_error("linux").unwrap().contains("Linux configuration writes are unavailable"));
        assert!(super::native_config_write_error("windows").unwrap().contains("Windows configuration writes are unavailable"));
        assert!(super::native_config_write_error("other").unwrap().contains("unavailable"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn refuses_linux_config_writes_without_touching_original_or_creating_backups() {
        let directory = std::env::temp_dir().join(format!("neurolink-gui-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let path = directory.join("config.json");
        let original = "{\"synthetic_secret\":\"original\"}";
        std::fs::write(&path, original).unwrap();

        let result = super::write_config(super::ConfigRequest {
            path: Some(path.to_string_lossy().into_owned()),
            distro: None,
            content: Some("{\"synthetic_secret\":\"replacement\"}".to_string()),
            expected_content: Some(original.to_string()),
            cwd: None,
        });

        assert!(result.err().unwrap().contains("Linux configuration writes are unavailable"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), original);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn writes_native_config_atomically_and_creates_backup() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory = std::env::temp_dir().join(format!("neurolink-gui-{unique}"));
        std::fs::create_dir_all(&directory).unwrap();
        let path = directory.join("proxy-config.yaml");
        std::fs::write(&path, "accounts:\n  openai:\n").unwrap();

        let backup = write_native_config_checked(
            &path,
            "accounts:\n  anthropic:\n    - name: primary\n",
            "accounts:\n  openai:\n",
        )
        .unwrap();

        assert!(std::path::Path::new(&backup).is_file());
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            "accounts:\n  anthropic:\n    - name: primary\n"
        );
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn refuses_external_changes_and_preserves_unique_backups() {
        let directory = std::env::temp_dir().join(format!("neurolink-gui-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&directory).unwrap();
        let path = directory.join("config.json");
        std::fs::write(&path, "{\"version\":1}").unwrap();

        assert!(super::write_native_config_checked(&path, "{\"version\":2}", "{\"version\":0}").is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{\"version\":1}");
        let first = super::write_native_config_checked(&path, "{\"version\":2}", "{\"version\":1}").unwrap();
        let second = super::write_native_config_checked(&path, "{\"version\":3}", "{\"version\":2}").unwrap();
        assert_ne!(first, second);
        assert_eq!(std::fs::read_to_string(first).unwrap(), "{\"version\":1}");
        assert_eq!(std::fs::read_to_string(second).unwrap(), "{\"version\":2}");
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[cfg(all(windows, debug_assertions))]
    #[test]
    #[ignore = "requires a build with an explicit fresh NEUROLINK_GUI_TEST_PROFILE"]
    fn isolated_profile_enforces_command_boundaries() {
        assert!(super::startup_profile::active(), "compile-time native profile required");
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args(["--exact", "tests::isolated_profile_command_fixture", "--nocapture"])
            .env_clear()
            .env("SystemRoot", std::env::var_os("SystemRoot").unwrap())
            .env("PATH", std::env::var_os("PATH").unwrap())
            .env("NEUROLINK_PROFILE_COMMAND_FIXTURE", "1");
        let output = command.output().unwrap();
        assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
    }

    #[cfg(all(windows, debug_assertions))]
    #[test]
    fn isolated_profile_command_fixture() {
        if std::env::var_os("NEUROLINK_PROFILE_COMMAND_FIXTURE").is_none() { return; }
        let root = super::startup_profile::prepare().unwrap().unwrap();
        let status = super::inspect_environment_status(Some("synthetic-wsl".into()));
        assert!(status.node.is_none() && status.npm.is_none() && status.neurolink.is_none());
        assert_eq!(status.issues.len(), 4);
        assert!(super::build_npm_command("install", Some("synthetic-wsl")).is_err());
        let request = super::RunRequest {
            executable: None, args: Vec::new(), cwd: None, distro: Some("synthetic-wsl".into()),
        };
        assert!(super::build_command(&request).is_err());
        let foreign = root.parent().unwrap().join(format!("native-foreign-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&foreign).unwrap();
        std::fs::write(foreign.join("sentinel"), "synthetic original").unwrap();
        assert!(super::create_openai_env(super::OpenAIRequest {
            directory: foreign.to_string_lossy().into_owned(), api_key: String::from(TEST_KEY),
            model: String::new(), distro: None,
        }).is_err());
        assert_eq!(std::fs::read_dir(&foreign).unwrap().count(), 1);
        std::fs::remove_file(foreign.join("sentinel")).unwrap();
        std::fs::remove_dir(foreign).unwrap();
        super::create_openai_env(super::OpenAIRequest {
            directory: root.join("project").to_string_lossy().into_owned(), api_key: String::from(TEST_KEY),
            model: "synthetic-model".into(), distro: None,
        }).unwrap();
        assert!(root.join("project").join(".env").is_file());
    }
}
