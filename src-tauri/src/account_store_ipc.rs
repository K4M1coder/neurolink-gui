use crate::installation_discovery::{Installation, Runtime};
use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashSet;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const PROBE: &str = include_str!("account_store_probe.js");
const ERROR: &str = "Account store inspection failed";
// Legacy base64 can decode 8 MiB to 6 MiB of Latin-1 JSON; projected keys
// can then occupy at most 12 MiB in UTF-8. One extra MiB covers 4096 row
// envelopes, an 8192-unit JSON-escaped path, and the response envelope.
const MAX_OUTPUT: usize = 13 * 1024 * 1024;

fn required_file<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<String>, D::Error> {
    Option::<String>::deserialize(deserializer)
}

fn required_option<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    deserializer: D,
) -> Result<Option<T>, D::Error> {
    Option::<T>::deserialize(deserializer)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AccountStoreRequest {
    installation: Installation,
    #[serde(deserialize_with = "required_file")]
    file: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AccountRow {
    key: String,
    has_access_token: bool,
    #[serde(deserialize_with = "required_option")]
    disabled: Option<bool>,
    #[serde(deserialize_with = "required_option")]
    expires_at: Option<f64>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(
    tag = "status",
    rename_all = "snake_case",
    try_from = "UncheckedResponse"
)]
pub enum AccountStoreResponse {
    Found {
        path: String,
        #[serde(rename = "schemaVersion")]
        schema_version: String,
        encoding: String,
        rows: Vec<AccountRow>,
    },
    Missing {
        path: String,
    },
}

#[derive(Deserialize)]
#[serde(tag = "status", rename_all = "snake_case", deny_unknown_fields)]
enum UncheckedResponse {
    Found {
        path: String,
        #[serde(rename = "schemaVersion")]
        schema_version: String,
        encoding: String,
        rows: Vec<AccountRow>,
    },
    Missing {
        path: String,
    },
}

fn bounded_text(value: &str) -> bool {
    !value.contains('\0') && value.encode_utf16().count() <= 8192
}

// Match ECMAScript String.trim() so native DTOs and the frontend agree.
fn js_whitespace(c: char) -> bool {
    matches!(c, '\u{0009}'..='\u{000d}' | '\u{0020}' | '\u{00a0}' | '\u{1680}' |
        '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' |
        '\u{205f}' | '\u{3000}' | '\u{feff}')
}

impl TryFrom<UncheckedResponse> for AccountStoreResponse {
    type Error = &'static str;

    fn try_from(value: UncheckedResponse) -> Result<Self, Self::Error> {
        let invalid = "Invalid account store response";
        match value {
            UncheckedResponse::Found {
                path,
                schema_version,
                encoding,
                rows,
            } => {
                let mut keys = HashSet::new();
                if !bounded_text(&path)
                    || rows.len() > 4096
                    || rows.iter().any(|row| {
                        !bounded_text(&row.key)
                            || row.key.trim_matches(js_whitespace).is_empty()
                            || !keys.insert(&row.key)
                    })
                {
                    return Err(invalid);
                }
                Ok(Self::Found {
                    path,
                    schema_version,
                    encoding,
                    rows,
                })
            }
            UncheckedResponse::Missing { path } => {
                if !bounded_text(&path) {
                    return Err(invalid);
                }
                Ok(Self::Missing { path })
            }
        }
    }
}

fn check_profile() -> Result<(), String> {
    if crate::startup_profile::active() || option_env!("NEUROLINK_GUI_TEST_PROFILE").is_some() {
        Err(ERROR.into())
    } else {
        Ok(())
    }
}

fn absolute(runtime: &Runtime, value: &str) -> bool {
    bounded_text(value)
        && match runtime {
            Runtime::Wsl { .. } | Runtime::LinuxNative => value.starts_with('/'),
            Runtime::WindowsNative => Path::new(value).is_absolute(),
        }
}

fn clean_host_env(command: &mut Command) {
    command.env_clear();
    for name in ["PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE"] {
        if let Some(value) = std::env::var_os(name) {
            command.env(name, value);
        }
    }
}

fn wsl_home_command(distribution: &str) -> Result<Command, String> {
    if distribution.trim().is_empty()
        || distribution.starts_with('-')
        || distribution.contains('\0')
    {
        return Err(ERROR.into());
    }
    let mut command = Command::new("wsl.exe");
    command.args([
        "--distribution",
        distribution,
        "--exec",
        "/usr/bin/printenv",
        "HOME",
    ]);
    clean_host_env(&mut command);
    Ok(command)
}

fn probe_command(request: &AccountStoreRequest, wsl_home: Option<&str>) -> Result<Command, String> {
    let installation = &request.installation;
    let file = serde_json::to_string(&request.file).map_err(|_| ERROR)?;
    let mut command = match &installation.runtime {
        Runtime::Wsl { distribution } => {
            let home = wsl_home.ok_or(ERROR)?;
            if !absolute(&installation.runtime, home) || home.contains(['\n', '\r']) {
                return Err(ERROR.into());
            }
            wsl_home_command(distribution)?;
            let mut selected = Command::new("wsl.exe");
            selected.args([
                "--distribution",
                distribution,
                "--exec",
                "/usr/bin/env",
                "-i",
                "PATH=/usr/bin:/bin",
            ]);
            selected.arg(format!("HOME={home}"));
            selected.arg(&installation.node);
            clean_host_env(&mut selected);
            selected
        }
        _ => {
            let mut command = Command::new(&installation.node);
            clean_host_env(&mut command);
            for name in ["HOME", "USERPROFILE"] {
                if let Some(value) = std::env::var_os(name) {
                    command.env(name, value);
                }
            }
            command
        }
    };
    command.args(["-e", PROBE, &file]);
    Ok(command)
}

fn run_bounded(mut command: Command, max: usize) -> Result<Vec<u8>, String> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    let mut child = command.spawn().map_err(|_| ERROR)?;
    let mut stdout = child.stdout.take().ok_or(ERROR)?;
    let reader = std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let result = stdout
            .by_ref()
            .take((max + 1) as u64)
            .read_to_end(&mut bytes);
        (result, bytes)
    });
    let deadline = Instant::now() + Duration::from_secs(30);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(20)),
            _ => {
                if let Err(error) = child.kill() {
                    log::error!(
                        "Account worker termination failed (OS code {:?})",
                        error.raw_os_error()
                    );
                    return Err(ERROR.into());
                }
                if let Err(error) = child.wait() {
                    log::error!(
                        "Account worker wait failed (OS code {:?})",
                        error.raw_os_error()
                    );
                }
                if reader.join().is_err() {
                    log::error!("Account worker reader failed during cleanup");
                }
                return Err(ERROR.into());
            }
        }
    };
    let (read, bytes) = reader.join().map_err(|_| ERROR)?;
    read.map_err(|_| ERROR)?;
    if !status.success() || bytes.len() > max {
        return Err(ERROR.into());
    }
    Ok(bytes)
}

fn inspect_blocking(request: AccountStoreRequest) -> Result<AccountStoreResponse, String> {
    check_profile()?;
    if request.installation.name != "@juspay/neurolink"
        || request.installation.version != "13.20.6"
        || request
            .file
            .as_ref()
            .is_some_and(|file| !absolute(&request.installation.runtime, file))
    {
        return Err(ERROR.into());
    }
    crate::verify_execution_installation_blocking(request.installation.clone())
        .map_err(|_| ERROR)?;
    let home = match &request.installation.runtime {
        Runtime::Wsl { distribution } => {
            let bytes = run_bounded(wsl_home_command(distribution)?, 8192)?;
            let text = String::from_utf8(bytes).map_err(|_| ERROR)?;
            let value = text.strip_suffix('\n').ok_or(ERROR)?;
            if value.contains(['\n', '\r']) || !absolute(&request.installation.runtime, value) {
                return Err(ERROR.into());
            }
            Some(value.to_owned())
        }
        _ => None,
    };
    let bytes = run_bounded(probe_command(&request, home.as_deref())?, MAX_OUTPUT)?;
    let response: AccountStoreResponse = serde_json::from_slice(&bytes).map_err(|_| ERROR)?;
    let response_path = match &response {
        AccountStoreResponse::Found { path, .. } | AccountStoreResponse::Missing { path } => path,
    };
    if request
        .file
        .as_ref()
        .is_some_and(|file| file != response_path)
    {
        return Err(ERROR.into());
    }
    match &response {
        AccountStoreResponse::Found {
            path,
            schema_version,
            encoding,
            rows,
        } => {
            if !absolute(&request.installation.runtime, path)
                || schema_version != "2.0"
                || !matches!(
                    encoding.as_str(),
                    "plain-json" | "utf8-obfuscation" | "legacy-obfuscation"
                )
                || rows.len() > 4096
                || rows.iter().any(|row| {
                    row.key.is_empty()
                        || row.key.encode_utf16().count() > 8192
                        || row.expires_at.is_some_and(|number| !number.is_finite())
                })
            {
                return Err(ERROR.into());
            }
        }
        AccountStoreResponse::Missing { path }
            if !absolute(&request.installation.runtime, path) =>
        {
            return Err(ERROR.into());
        }
        AccountStoreResponse::Missing { .. } => {}
    }
    crate::verify_execution_installation_blocking(request.installation).map_err(|_| ERROR)?;
    Ok(response)
}

#[tauri::command]
pub async fn inspect_account_store(
    request: AccountStoreRequest,
) -> Result<AccountStoreResponse, String> {
    check_profile()?;
    tauri::async_runtime::spawn_blocking(move || inspect_blocking(request))
        .await
        .map_err(|_| ERROR.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn wsl_installation() -> Installation {
        Installation {
            runtime: Runtime::Wsl {
                distribution: "Selected Ubuntu".into(),
            },
            node: "/usr/bin/node".into(),
            package: "/selected package".into(),
            entry: "/selected package/cli.js".into(),
            name: "@juspay/neurolink".into(),
            version: "13.20.6".into(),
        }
    }

    fn response_with_keys(keys: &[&str]) -> serde_json::Value {
        json!({
            "status": "found", "path": "/synthetic/tokens.json",
            "schemaVersion": "2.0", "encoding": "plain-json",
            "rows": keys.iter().map(|key| json!({
                "key": key, "hasAccessToken": false, "disabled": null, "expiresAt": null
            })).collect::<Vec<_>>()
        })
    }

    #[test]
    fn account_store_dto_rejects_whitespace_key() {
        assert!(
            serde_json::from_value::<AccountStoreResponse>(response_with_keys(&[" \t\n"])).is_err()
        );
        assert!(
            serde_json::from_value::<AccountStoreResponse>(response_with_keys(&["\u{feff}"]))
                .is_err()
        );
    }

    #[test]
    fn account_store_dto_rejects_nul_key() {
        assert!(
            serde_json::from_value::<AccountStoreResponse>(response_with_keys(&["a\0b"])).is_err()
        );
    }

    #[test]
    fn account_store_dto_rejects_duplicate_keys() {
        assert!(
            serde_json::from_value::<AccountStoreResponse>(response_with_keys(&["same", "same"]))
                .is_err()
        );
    }

    #[test]
    fn account_store_dto_rejects_overlong_key() {
        let key = "🔑".repeat(4097);
        assert!(
            serde_json::from_value::<AccountStoreResponse>(response_with_keys(&[&key])).is_err()
        );
        let boundary = "🔑".repeat(4096);
        assert!(
            serde_json::from_value::<AccountStoreResponse>(response_with_keys(&[&boundary]))
                .is_ok()
        );
    }

    #[test]
    fn account_store_request_path_rejects_overlong() {
        let path = format!("/{}", "🔑".repeat(4096));
        let runtime = Runtime::Wsl {
            distribution: "synthetic".into(),
        };
        assert!(!absolute(&runtime, &path));
        assert!(absolute(&runtime, &format!("/{}", "x".repeat(8191))));
        assert!(!absolute(&runtime, "/private\0path"));
    }

    #[test]
    fn account_store_dto_rejects_overlong_paths() {
        let path = format!("/{}", "🔑".repeat(4096));
        let missing = json!({ "status": "missing", "path": &path });
        assert!(serde_json::from_value::<AccountStoreResponse>(missing).is_err());
        let boundary = json!({ "status": "missing", "path": format!("/{}", "x".repeat(8191)) });
        assert!(serde_json::from_value::<AccountStoreResponse>(boundary).is_ok());
        let mut found = response_with_keys(&["valid"]);
        found["path"] = json!(path);
        assert!(serde_json::from_value::<AccountStoreResponse>(found).is_err());
    }

    #[test]
    fn account_store_output_accepts_projection_above_nine_mib() {
        let mut command = Command::new("node");
        clean_host_env(&mut command);
        command.args(["-e", "process.stdout.write('x'.repeat(10*1024*1024))"]);
        assert_eq!(
            run_bounded(command, MAX_OUTPUT).unwrap().len(),
            10 * 1024 * 1024
        );
    }

    #[test]
    fn account_store_dto_rejects_nul_response_paths() {
        let missing = json!({ "status": "missing", "path": "/private\0path" });
        assert!(serde_json::from_value::<AccountStoreResponse>(missing).is_err());
        let mut found = response_with_keys(&["valid"]);
        found["path"] = json!("/private\0path");
        assert!(serde_json::from_value::<AccountStoreResponse>(found).is_err());
    }

    #[test]
    fn account_store_request_and_wsl_commands_are_strict() {
        let installation = wsl_installation();
        let value = json!({ "installation": installation, "file": null });
        assert!(serde_json::from_value::<AccountStoreRequest>(value.clone()).is_ok());
        let mut missing = value.clone();
        missing.as_object_mut().unwrap().remove("file");
        assert!(serde_json::from_value::<AccountStoreRequest>(missing).is_err());
        let mut extra = value.clone();
        extra["args"] = json!(["private"]);
        assert!(serde_json::from_value::<AccountStoreRequest>(extra).is_err());
        let mut extra_installation = value.clone();
        extra_installation["installation"]["args"] = json!([]);
        assert!(serde_json::from_value::<AccountStoreRequest>(extra_installation).is_err());
        let request: AccountStoreRequest = serde_json::from_value(value).unwrap();
        let home_command = wsl_home_command("Selected Ubuntu").unwrap();
        let args: Vec<_> = home_command
            .get_args()
            .map(|arg| arg.to_string_lossy())
            .collect();
        assert_eq!(
            args,
            [
                "--distribution",
                "Selected Ubuntu",
                "--exec",
                "/usr/bin/printenv",
                "HOME"
            ]
        );
        let command = probe_command(&request, Some("/home/name with spaces")).unwrap();
        let args: Vec<_> = command
            .get_args()
            .map(|arg| arg.to_string_lossy())
            .collect();
        assert_eq!(
            &args[..8],
            [
                "--distribution",
                "Selected Ubuntu",
                "--exec",
                "/usr/bin/env",
                "-i",
                "PATH=/usr/bin:/bin",
                "HOME=/home/name with spaces",
                "/usr/bin/node"
            ]
        );
        assert!(!args.iter().any(|arg| arg.contains("NODE_OPTIONS")));
        assert!(probe_command(&request, Some("relative")).is_err());
        assert!(wsl_home_command("-invalid").is_err());
    }

    #[test]
    fn account_store_rejects_bad_context_without_exposing_it() {
        let mut installation = wsl_installation();
        installation.version = "private-unsupported".into();
        let request = AccountStoreRequest {
            installation,
            file: Some("/private-store".into()),
        };
        let error = tauri::async_runtime::block_on(inspect_account_store(request)).unwrap_err();
        assert_eq!(error, ERROR);
        assert!(!error.contains("private"));
    }

    #[test]
    #[ignore = "requires a build with an explicit isolated profile"]
    fn account_store_profile_refuses_before_probes() {
        assert!(option_env!("NEUROLINK_GUI_TEST_PROFILE").is_some());
        assert!(check_profile().is_err());
        let request = AccountStoreRequest {
            installation: wsl_installation(),
            file: Some("/private-store".into()),
        };
        assert_eq!(
            tauri::async_runtime::block_on(inspect_account_store(request)).unwrap_err(),
            ERROR
        );
    }

    #[test]
    fn account_store_synthetic_end_to_end() {
        const MODE: &str = "NEUROLINK_ACCOUNT_SNAPSHOT_FIXTURE";
        const ROOT: &str = "NEUROLINK_ACCOUNT_SNAPSHOT_ROOT";
        if std::env::var_os(MODE).is_some() {
            let root = std::path::PathBuf::from(std::env::var_os(ROOT).unwrap());
            let node_output = Command::new("node")
                .args(["-p", "process.execPath"])
                .env_remove("NODE_OPTIONS")
                .env_remove("NODE_PATH")
                .env_remove("NODE_V8_COVERAGE")
                .env_remove("NODE_COMPILE_CACHE")
                .output()
                .unwrap();
            assert!(node_output.status.success());
            let node = String::from_utf8(node_output.stdout)
                .unwrap()
                .trim()
                .to_owned();
            let package = root.join("package");
            let selection = crate::installation_discovery::Selection {
                runtime: if cfg!(windows) {
                    Runtime::WindowsNative
                } else {
                    Runtime::LinuxNative
                },
                node,
                package: package.to_string_lossy().into_owned(),
            };
            let installation = match crate::installation_discovery::discover(&selection) {
                crate::installation_discovery::Outcome::Found(value) => value,
                other => panic!("synthetic discovery failed: {other:?}"),
            };
            let file = root.join("tokens.json");
            let names = |directory: &Path| {
                let mut entries: Vec<_> = std::fs::read_dir(directory)
                    .unwrap()
                    .map(|entry| entry.unwrap().file_name())
                    .collect();
                entries.sort();
                entries
            };
            let before_bytes = std::fs::read(&file).unwrap();
            let before_root = names(&root);
            let before_package = names(&package);
            let request = AccountStoreRequest {
                installation: installation.clone(),
                file: Some(file.to_string_lossy().into_owned()),
            };
            let response = tauri::async_runtime::block_on(inspect_account_store(request)).unwrap();
            let result = serde_json::to_value(response).unwrap();
            assert_eq!(result["status"], "found");
            assert_eq!(result["rows"][0]["key"], "synthetic");
            assert_eq!(result["rows"][0]["hasAccessToken"], true);
            assert!(!result.to_string().contains("synthetic-secret"));
            assert_eq!(std::fs::read(&file).unwrap(), before_bytes);
            assert_eq!(names(&root), before_root);
            assert_eq!(names(&package), before_package);
            assert!(!root.join("entry-ran").exists());
            assert!(!root.join("preload-ran").exists());
            std::fs::write(&file, b"{corrupt-synthetic-secret").unwrap();
            let corrupt_bytes = std::fs::read(&file).unwrap();
            let corrupt_root = names(&root);
            let corrupt_package = names(&package);
            let corrupt_request = AccountStoreRequest {
                installation: installation.clone(),
                file: Some(file.to_string_lossy().into_owned()),
            };
            assert_eq!(
                tauri::async_runtime::block_on(inspect_account_store(corrupt_request)).unwrap_err(),
                ERROR
            );
            assert_eq!(std::fs::read(&file).unwrap(), corrupt_bytes);
            assert_eq!(names(&root), corrupt_root);
            assert_eq!(names(&package), corrupt_package);
            let mut altered = installation;
            altered.entry.push_str("-changed");
            let request = AccountStoreRequest {
                installation: altered,
                file: Some(file.to_string_lossy().into_owned()),
            };
            assert_eq!(
                tauri::async_runtime::block_on(inspect_account_store(request)).unwrap_err(),
                ERROR
            );
            assert!(!root.join("entry-ran").exists());
            return;
        }
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests")
            .join(format!(".account-native-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(root.join("package")).unwrap();
        let marker = root.join("entry-ran").to_string_lossy().into_owned();
        let entry = format!(
            "require('node:fs').writeFileSync({}, 'ran')",
            serde_json::to_string(&marker).unwrap()
        );
        std::fs::write(root.join("package/cli.js"), entry).unwrap();
        let preload_marker = root.join("preload-ran").to_string_lossy().into_owned();
        let preload = format!(
            "require('node:fs').writeFileSync({}, 'ran')",
            serde_json::to_string(&preload_marker).unwrap()
        );
        std::fs::write(root.join("preload.cjs"), preload).unwrap();
        std::fs::write(
            root.join("package/package.json"),
            r#"{"name":"@juspay/neurolink","version":"13.20.6","bin":{"neurolink":"cli.js"}}"#,
        )
        .unwrap();
        std::fs::write(root.join("tokens.json"), r#"{"version":"2.0","providers":{"synthetic":{"tokens":{"accessToken":"synthetic-secret"}}}}"#).unwrap();
        let mut child = Command::new(std::env::current_exe().unwrap());
        child
            .args([
                "--exact",
                "account_store_ipc::tests::account_store_synthetic_end_to_end",
                "--nocapture",
            ])
            .env_clear()
            .env(MODE, "1")
            .env(ROOT, &root)
            .env("HOME", &root)
            .env("USERPROFILE", &root)
            .env(
                "NODE_OPTIONS",
                format!("--require \"{}\"", root.join("preload.cjs").display()),
            )
            .env("NODE_V8_COVERAGE", root.join("coverage"))
            .env("NODE_COMPILE_CACHE", root.join("cache"))
            .env("OPENAI_API_KEY", "synthetic-provider-secret");
        for name in ["PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE"] {
            if let Some(value) = std::env::var_os(name) {
                child.env(name, value);
            }
        }
        let status = child.status().unwrap();
        assert!(
            status.success(),
            "synthetic worker failed; fixture preserved at {}",
            root.display()
        );
        assert!(!root.join("entry-ran").exists());
        assert!(!root.join("preload-ran").exists());
        assert!(!root.join("coverage").exists());
        assert!(!root.join("cache").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "opt-in: existing Ubuntu-24.04 Node, exclusive synthetic files, no SDK"]
    fn account_store_live_wsl_synthetic_end_to_end() {
        assert_eq!(
            std::env::var("NEUROLINK_ACCOUNT_WSL_CHECK").as_deref(),
            Ok("1")
        );
        assert!(option_env!("NEUROLINK_GUI_TEST_PROFILE").is_none());
        const FIXTURE: &str = r#"
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os'),assert=require('node:assert/strict');
const [action,root]=process.argv.slice(1);
assert(/^\/tmp\/nl-wsl-account-[0-9a-f-]{36}$/.test(root));
const file=name=>path.join(root,name),pkg=file('package with spaces');
const names=dir=>fs.readdirSync(dir).sort();
const write=(name,value)=>fs.writeFileSync(file(name),value,{flag:'wx',mode:0o600});
if(action==='create'){
  fs.mkdirSync(root,{mode:0o700});fs.mkdirSync(pkg,{mode:0o700});
  write('.owner',root);
  write('package with spaces/package.json',JSON.stringify({name:'@juspay/neurolink',version:'13.20.6',bin:{neurolink:'cli.js'}}));
  write('package with spaces/cli.js',`require('node:fs').writeFileSync(${JSON.stringify(file('entry-ran'))},'ran')`);
  const text=JSON.stringify({version:'2.0',providers:{['caf\u00e9']:{tokens:{['accessToken']:'synthetic-secret',expiresAt:9e20},disabled:false}}});
  const key=crypto.createHash('sha256').update(os.homedir()+'-neurolink-token-store').digest(),bytes=Buffer.from(text);
  for(let i=0;i<bytes.length;i++)bytes[i]^=key[i%key.length];
  write('tokens.json','nlts2:'+bytes.toString('base64'));
  const large=JSON.stringify({version:'2.0',providers:Object.fromEntries(Array.from({length:770},(_,i)=>['\u00e9'.repeat(7790)+i,{tokens:{}}]))});
  const legacyKey=crypto.createHash('sha256').update(os.homedir()+'-neurolink-token-store').digest('hex'),legacy=Buffer.from(large,'latin1');
  for(let i=0;i<legacy.length;i++)legacy[i]^=legacyKey.charCodeAt(i%legacyKey.length);
  const encoded=legacy.toString('base64');assert(Buffer.byteLength(encoded)<=8*1024*1024);
  write('legacy.json',encoded);
}else{
  assert.equal(fs.readFileSync(file('.owner'),'utf8'),root);
  if(action==='snapshot'){
    const snapshot={};
    for(const name of ['',...names(root),'package with spaces/cli.js','package with spaces/package.json']){
      const target=file(name),stat=fs.lstatSync(target,{bigint:true});
      assert(stat.isFile()||stat.isDirectory());
      snapshot[name]={mode:String(stat.mode),ino:String(stat.ino),size:String(stat.size),mtime:String(stat.mtimeNs),ctime:String(stat.ctimeNs)};
      if(stat.isDirectory())snapshot[name].entries=names(target);
      else snapshot[name].sha=crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
    }
    process.stdout.write(JSON.stringify(snapshot));
  }else if(action==='corrupt'){
    fs.writeFileSync(file('tokens.json'),'{corrupt-synthetic-secret');
  }else if(action==='cleanup'){
    assert.deepEqual(names(root),['.owner','legacy.json','package with spaces','tokens.json']);
    assert.deepEqual(names(pkg),['cli.js','package.json']);
    for(const name of ['legacy.json','tokens.json','package with spaces/cli.js','package with spaces/package.json','.owner']){
      assert(fs.lstatSync(file(name)).isFile());fs.unlinkSync(file(name));
    }
    fs.rmdirSync(pkg);fs.rmdirSync(root);
  }else throw Error('invalid fixture action');
}
"#;
        let root = format!("/tmp/nl-wsl-account-{}", uuid::Uuid::new_v4());
        eprintln!("Exclusive WSL account fixture, retained on failure: {root}");
        let home_bytes = run_bounded(wsl_home_command("Ubuntu-24.04").unwrap(), 8192).unwrap();
        let home_text = String::from_utf8(home_bytes).unwrap();
        let home = home_text.strip_suffix('\n').unwrap();
        assert!(absolute(&wsl_installation().runtime, home));
        let fixture = |action: &str| {
            let mut command = Command::new("wsl.exe");
            clean_host_env(&mut command);
            command.args([
                "--distribution",
                "Ubuntu-24.04",
                "--exec",
                "/usr/bin/env",
                "-i",
                "PATH=/usr/bin:/bin",
                &format!("HOME={home}"),
                "/usr/bin/node",
                "-e",
                FIXTURE,
                action,
                &root,
            ]);
            run_bounded(command, 65536).unwrap()
        };
        fixture("create");
        let installation = Installation {
            runtime: Runtime::Wsl {
                distribution: "Ubuntu-24.04".into(),
            },
            node: "/usr/bin/node".into(),
            package: format!("{root}/package with spaces"),
            entry: format!("{root}/package with spaces/cli.js"),
            name: "@juspay/neurolink".into(),
            version: "13.20.6".into(),
        };
        let read = |file: &str| {
            tauri::async_runtime::block_on(inspect_account_store(AccountStoreRequest {
                installation: installation.clone(),
                file: Some(format!("{root}/{file}")),
            }))
        };
        let before = fixture("snapshot");
        let modern = serde_json::to_value(read("tokens.json").unwrap()).unwrap();
        assert_eq!(modern["encoding"], "utf8-obfuscation");
        assert_eq!(modern["rows"][0]["key"], "caf\u{e9}");
        assert_eq!(modern["rows"][0]["hasAccessToken"], true);
        assert_eq!(modern["rows"][0]["disabled"], false);
        assert_eq!(modern["rows"][0]["expiresAt"], json!(9e20));
        assert!(!modern.to_string().contains("synthetic-secret"));
        assert_eq!(fixture("snapshot"), before);
        let legacy = read("legacy.json").unwrap();
        let serialized = serde_json::to_vec(&legacy).unwrap();
        assert!(serialized.len() > 9 * 1024 * 1024);
        assert!(serialized.len() < MAX_OUTPUT);
        let AccountStoreResponse::Found { encoding, rows, .. } = legacy else {
            panic!("Legacy synthetic store was not found");
        };
        assert_eq!(encoding, "legacy-obfuscation");
        assert_eq!(rows.len(), 770);
        assert_eq!(fixture("snapshot"), before);
        assert_eq!(
            serde_json::to_value(read("absent.json").unwrap()).unwrap(),
            json!({"status":"missing","path":format!("{root}/absent.json")})
        );
        assert_eq!(fixture("snapshot"), before);
        fixture("corrupt");
        let corrupt_before = fixture("snapshot");
        assert_eq!(read("tokens.json").unwrap_err(), ERROR);
        assert_eq!(fixture("snapshot"), corrupt_before);
        fixture("cleanup");
        eprintln!("WSL account fixture verified and removed: {root}");
    }
}
