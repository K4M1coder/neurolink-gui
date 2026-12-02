use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::io::Write;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, State};

struct ProcessState {
    children: Arc<Mutex<HashMap<String, Child>>>,
    stdin: Arc<Mutex<HashMap<String, ChildStdin>>>,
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
}

fn wsl_command(distro: &str, program: &str, args: &[&str]) -> Command {
    let mut command = Command::new("wsl.exe");
    command.arg("-d").arg(distro).arg("--").arg(program);
    command.args(args);
    command
}

fn command_output(command: &mut Command) -> Option<String> {
    let output = command.output().ok()?;
    if !output.status.success() {
        return None;
    }
    let value = String::from_utf8_lossy(&output.stdout).trim().to_string();
    (!value.is_empty()).then_some(redact(&value))
}

fn inspect_native_version(program: &str, args: &[&str]) -> Option<String> {
    command_output(&mut Command::new(program).args(args))
}

fn inspect_environment_status(distro: Option<String>) -> EnvironmentStatus {
    let runtime = if distro.is_some() { "wsl" } else if cfg!(windows) { "windows" } else { "linux" }.to_string();
    let (node, npm, neurolink) = if let Some(distro) = distro.as_deref() {
        (
            command_output(&mut wsl_command(distro, "node", &["--version"])),
            command_output(&mut wsl_command(distro, "npm", &["--version"])),
            command_output(&mut wsl_command(distro, "neurolink", &["--version"])),
        )
    } else if cfg!(windows) {
        (
            inspect_native_version("node.exe", &["--version"]),
            inspect_native_version("npm.cmd", &["--version"]),
            inspect_native_version("neurolink.cmd", &["--version"]),
        )
    } else {
        (
            inspect_native_version("node", &["--version"]),
            inspect_native_version("npm", &["--version"]),
            inspect_native_version("neurolink", &["--version"]),
        )
    };

    let mut wsl_distributions = Vec::new();
    if cfg!(windows) {
        if let Some(output) = command_output(&mut {
            let mut command = Command::new("wsl.exe");
            command.arg("-l").arg("-q");
            command
        }) {
            wsl_distributions = output
                .lines()
                .map(|line| line.trim().trim_end_matches('\0').to_string())
                .filter(|line| !line.is_empty())
                .collect();
        }
    }

    EnvironmentStatus {
        runtime,
        node,
        npm,
        neurolink,
        wsl_distributions,
    }
}

fn build_npm_command(action: &str, distro: Option<&str>) -> Result<Command, String> {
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

fn native_config_candidates() -> Vec<String> {
    let mut candidates = Vec::new();
    if let Some(home) = native_home() {
        for name in ["proxy-config.yaml", "proxy-config.yml", "proxy-config.json"] {
            let path = home.join(".neurolink").join(name);
            if path.is_file() {
                candidates.push(path.to_string_lossy().into_owned());
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        for name in ["neurolink.config.yaml", "neurolink.config.yml", "neurolink.config.json"] {
            let path = cwd.join(name);
            if path.is_file() {
                candidates.push(path.to_string_lossy().into_owned());
            }
        }
    }
    candidates
}

fn wsl_config_candidates(distro: &str) -> Vec<String> {
    let script = r#"import glob, os
paths = []
for suffix in ('*.yaml','*.yml','*.json'):
    paths.extend(glob.glob(os.path.expanduser('~/.neurolink/*config*' + suffix)))
paths += [p for p in ('neurolink.config.yaml','neurolink.config.yml','neurolink.config.json') if os.path.isfile(p)]
print('\n'.join(p for p in sorted(set(paths)) if os.path.isfile(p)))"#;
    let mut command = wsl_command(distro, "python3", &["-c", script]);
    command_output(&mut command)
        .unwrap_or_default()
        .lines()
        .map(str::to_string)
        .collect()
}

#[tauri::command]
fn list_config_files(request: ConfigRequest) -> Vec<String> {
    if let Some(distro) = request.distro.as_deref() {
        wsl_config_candidates(distro)
    } else {
        native_config_candidates()
    }
}

#[tauri::command]
fn read_config(request: ConfigRequest) -> Result<ConfigDocument, String> {
    let path = request.path.clone().ok_or_else(|| "A configuration path is required".to_string())?;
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

fn write_native_config(path: &str, content: &str) -> Result<Option<String>, String> {
    validate_config_content(path, content)?;
    let target = Path::new(path);
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|error| redact(&format!("Unable to create configuration directory: {error}")))?;
    }

    let mut backup = None;
    if target.exists() {
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let backup_path = target.with_extension(format!("{}backup-{}", target.extension().and_then(|v| v.to_str()).map(|v| format!("{v}.")).unwrap_or_default(), timestamp));
        fs::copy(target, &backup_path).map_err(|error| redact(&format!("Unable to create configuration backup: {error}")))?;
        backup = Some(backup_path.to_string_lossy().into_owned());
    }

    let temp_path = target.with_extension(format!("{}.tmp", target.extension().and_then(|v| v.to_str()).unwrap_or("config")));
    fs::write(&temp_path, content).map_err(|error| redact(&format!("Unable to write configuration: {error}")))?;
    fs::rename(&temp_path, target).map_err(|error| {
        let _ = fs::remove_file(&temp_path);
        redact(&format!("Unable to replace configuration atomically: {error}"))
    })?;
    Ok(backup)
}

#[tauri::command]
fn write_config(request: ConfigRequest) -> Result<ConfigWriteResult, String> {
    let path = request.path.clone().ok_or_else(|| "A configuration path is required".to_string())?;
    let content = request.content.ok_or_else(|| "Configuration content is required".to_string())?;
    validate_config_content(&path, &content)?;

    let backup_path = if let Some(distro) = request.distro.as_deref() {
        let script = r#"import sys, pathlib, time, os
path = pathlib.Path(sys.argv[1])
content = sys.stdin.read()
backup = None
if path.exists():
    backup = path.with_name(path.name + '.backup-' + str(int(time.time())))
    backup.write_text(path.read_text(encoding='utf-8'), encoding='utf-8')
path.parent.mkdir(parents=True, exist_ok=True)
tmp = path.with_name(path.name + '.tmp')
tmp.write_text(content, encoding='utf-8')
os.replace(tmp, path)
print(str(backup) if backup else '')"#;
        let mut command = wsl_command(distro, "python3", &["-c", script, &path]);
        command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = command.spawn().map_err(|error| redact(&format!("Unable to write WSL configuration: {error}")))?;
        child.stdin.take().ok_or_else(|| "Unable to open WSL configuration input".to_string())?.write_all(content.as_bytes())
            .map_err(|error| redact(&format!("Unable to send WSL configuration: {error}")))?;
        let output = child.wait_with_output().map_err(|error| redact(&format!("Unable to finish WSL configuration write: {error}")))?;
        if !output.status.success() {
            return Err(redact(&String::from_utf8_lossy(&output.stderr).to_string()));
        }
        let backup = String::from_utf8_lossy(&output.stdout).trim().to_string();
        (!backup.is_empty()).then_some(backup)
    } else {
        write_native_config(&path, &content)?
    };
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

fn build_command(request: &RunRequest) -> (String, Command) {
    let executable = request.executable.clone().unwrap_or_else(|| {
        if cfg!(windows) {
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
        return ("wsl.exe".to_string(), wsl);
    }

    for arg in &request.args {
        command.arg(arg);
    }
    if let Some(cwd) = &request.cwd {
        command.current_dir(cwd);
    }
    (command.get_program().to_string_lossy().into_owned(), command)
}

#[tauri::command]
fn discover_cli(request: RunRequest) -> Result<String, String> {
    let executable = request
        .executable
        .clone()
        .unwrap_or_else(|| {
            if cfg!(windows) {
                "neurolink.cmd".to_string()
            } else {
                "neurolink".to_string()
            }
        });
    let mut args = request.args;
    if args.is_empty() {
        args.push("--help".to_string());
    } else if args.last().map(String::as_str) != Some("--help") {
        args.push("--help".to_string());
    }
    let mut command = if let Some(distro) = &request.distro {
        let mut wsl = Command::new("wsl.exe");
        wsl.arg("-d").arg(distro);
        if let Some(cwd) = &request.cwd {
            wsl.arg("--cd").arg(cwd);
        }
        wsl.arg("--").arg(&executable);
        wsl.args(args);
        wsl
    } else {
        let mut native = Command::new(executable.clone());
        if let Some(cwd) = &request.cwd {
            native.current_dir(cwd);
        }
        native.args(args);
        native
    };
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
fn run_cli(app: tauri::AppHandle, state: State<'_, ProcessState>, request: RunRequest) -> Result<String, String> {
    let session_id = uuid::Uuid::new_v4().to_string();
    let (_, mut command) = build_command(&request);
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
        state.stdin.lock().unwrap().insert(session_id.clone(), stdin);
    }

    let event_name = format!("neurolink-output-{session_id}");
    let finished_name = format!("neurolink-finished-{session_id}");
    let children = state.children.clone();
    let stdin = state.stdin.clone();
    let id = session_id.clone();
    std::thread::spawn(move || {
        if let Some(stdout) = stdout {
            let reader = BufReader::new(stdout);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app.emit(&event_name, serde_json::json!({"stream":"stdout","text":redact(&line)}));
            }
        }
        if let Some(stderr) = stderr {
            let reader = BufReader::new(stderr);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app.emit(&event_name, serde_json::json!({"stream":"stderr","text":redact(&line)}));
            }
        }
        let status = children
            .lock()
            .unwrap()
            .get_mut(&id)
            .and_then(|child| child.wait().ok());
        children.lock().unwrap().remove(&id);
        stdin.lock().unwrap().remove(&id);
        let _ = app.emit(&finished_name, status.map(|value| value.code()).unwrap_or(None));
    });

    Ok(session_id)
}

#[tauri::command]
fn cancel_cli(state: State<'_, ProcessState>, session_id: String) -> Result<bool, String> {
    let mut children = state.children.lock().map_err(|_| "Process state unavailable")?;
    if let Some(child) = children.get_mut(&session_id) {
        child.kill().map_err(|error| format!("Unable to cancel process: {error}"))?;
        state.stdin.lock().unwrap().remove(&session_id);
        Ok(true)
    } else {
        Ok(false)
    }
}

#[tauri::command]
fn send_cli_input(
    state: State<'_, ProcessState>,
    session_id: String,
    input: String,
) -> Result<bool, String> {
    let mut stdin = state.stdin.lock().map_err(|_| "Process input unavailable")?;
    let process_stdin = stdin
        .get_mut(&session_id)
        .ok_or_else(|| "No active process input".to_string())?;
    writeln!(process_stdin, "{input}")
        .map_err(|error| redact(&format!("Unable to send process input: {error}")))?;
    process_stdin
        .flush()
        .map_err(|error| redact(&format!("Unable to flush process input: {error}")))?;
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ProcessState {
            children: Arc::new(Mutex::new(HashMap::new())),
            stdin: Arc::new(Mutex::new(HashMap::new())),
        })
        .invoke_handler(tauri::generate_handler![
            discover_cli,
            run_cli,
            cancel_cli,
            send_cli_input,
            inspect_environment,
            manage_neurolink,
            list_config_files,
            read_config,
            write_config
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
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
    use super::{
        build_command, build_npm_command, discover_cli, redact, validate_config_content,
        write_native_config, RunRequest,
    };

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
        let (program, command) = build_command(&request);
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
    fn rejects_invalid_yaml_before_config_write() {
        let error = validate_config_content("/tmp/neuro.yaml", "accounts: [").unwrap_err();
        assert!(error.contains("Invalid YAML configuration"));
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

        let backup = write_native_config(
            &path.to_string_lossy(),
            "accounts:\n  anthropic:\n    - name: primary\n",
        )
        .unwrap();

        assert!(backup.is_some());
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            "accounts:\n  anthropic:\n    - name: primary\n"
        );
        std::fs::remove_dir_all(directory).unwrap();
    }
}
