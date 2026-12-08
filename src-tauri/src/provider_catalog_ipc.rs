use crate::installation_discovery::{Installation, Outcome, Runtime, Selection, discover};
use crate::provider_contract::ProviderCatalog;
use crate::provider_snapshot::{acquire_from_snapshot, acquire_provider_catalog};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const WSL_PROBE: &str = include_str!("provider_catalog_probe.js");
const MAX_OUTPUT: usize = 8 * 1024 * 1024;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct WslSnapshot {
    files: BTreeMap<String, String>,
}

#[derive(Debug, Serialize)]
pub struct ProviderCatalogResponse {
    pub installation: Installation,
    pub catalog: ProviderCatalog,
    pub source: &'static str,
}

fn check_profile() -> Result<(), String> {
    if crate::startup_profile::active() || option_env!("NEUROLINK_GUI_TEST_PROFILE").is_some() {
        Err("Provider catalogue is unavailable in the isolated test profile".into())
    } else {
        Ok(())
    }
}

fn validate_installation(selection: &Selection, installation: &Installation) -> Result<(), String> {
    if installation.runtime != selection.runtime
        || installation.node != selection.node
        || installation.package != selection.package
    {
        return Err("Selected installation provenance changed".into());
    }
    if installation.name != "@juspay/neurolink" || installation.version != "13.20.6" {
        return Err("Unsupported NeuroLink package or version".into());
    }
    if installation.entry.is_empty() {
        return Err("Invalid selected installation provenance".into());
    }
    Ok(())
}

fn build_wsl_snapshot_command(installation: &Installation) -> Result<Command, String> {
    let Runtime::Wsl { distribution } = &installation.runtime else {
        return Err("Selected runtime is not WSL".into());
    };
    if distribution.trim().is_empty()
        || distribution.starts_with('-')
        || distribution.contains('\0')
        || [
            &installation.node,
            &installation.package,
            &installation.entry,
        ]
        .iter()
        .any(|path| !path.starts_with('/') || path.contains('\0'))
    {
        return Err("Invalid selected WSL installation".into());
    }
    let mut command = Command::new("wsl.exe");
    command
        .args([
            "--distribution",
            distribution,
            "--exec",
            "/usr/bin/env",
            "-i",
            "PATH=/usr/bin:/bin",
            &installation.node,
            "--input-type=module",
            "-e",
            WSL_PROBE,
            &installation.node,
            &installation.package,
            &installation.entry,
        ])
        .env_clear();
    for name in ["PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE"] {
        if let Some(value) = std::env::var_os(name) {
            command.env(name, value);
        }
    }
    Ok(command)
}

fn run_wsl_snapshot(installation: &Installation) -> Result<ProviderCatalog, String> {
    let mut command = build_wsl_snapshot_command(installation)?;
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    let mut child = command
        .spawn()
        .map_err(|_| "Selected WSL metadata process could not start")?;
    let mut stdout = child
        .stdout
        .take()
        .ok_or("Cannot capture provider metadata")?;
    let reader = std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let result = stdout
            .by_ref()
            .take((MAX_OUTPUT + 1) as u64)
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
                        "Provider metadata termination failed (OS code {:?})",
                        error.raw_os_error()
                    );
                }
                if let Err(error) = child.wait() {
                    log::error!(
                        "Provider metadata wait failed (OS code {:?})",
                        error.raw_os_error()
                    );
                }
                if reader.join().is_err() {
                    log::error!("Provider metadata reader failed during cleanup");
                }
                return Err("Selected WSL metadata acquisition failed".into());
            }
        }
    };
    let (read_result, output) = reader.join().map_err(|_| "Cannot read provider metadata")?;
    read_result.map_err(|_| "Cannot read provider metadata")?;
    if !status.success() {
        return Err("Selected WSL metadata acquisition failed".into());
    }
    if output.len() > MAX_OUTPUT {
        return Err("Provider metadata exceeded the output limit".into());
    }
    let snapshot: WslSnapshot =
        serde_json::from_slice(&output).map_err(|_| "Invalid provider metadata response")?;
    acquire_from_snapshot(
        snapshot
            .files
            .into_iter()
            .map(|(name, contents)| (name, contents.into_bytes()))
            .collect(),
    )
}

fn discover_and_acquire(selection: Selection) -> Result<ProviderCatalogResponse, String> {
    check_profile()?;
    let installation = match discover(&selection) {
        Outcome::Found(installation) => installation,
        Outcome::Missing { .. } => return Err("Selected Node was not found".into()),
        Outcome::Unsupported { .. } => {
            return Err("Selected runtime is unsupported on this host".into());
        }
        Outcome::Error { .. } => return Err("Selected installation could not be verified".into()),
    };
    validate_installation(&selection, &installation)?;
    let result = match installation.runtime {
        Runtime::Wsl { .. } => run_wsl_snapshot(&installation),
        Runtime::WindowsNative | Runtime::LinuxNative => {
            acquire_provider_catalog(Path::new(&installation.package))
        }
    };
    let catalog =
        result.map_err(|_| "Provider catalogue metadata could not be verified".to_string())?;
    match discover(&selection) {
        Outcome::Found(after) if after == installation => {}
        _ => return Err("Selected installation changed during acquisition".into()),
    }
    Ok(ProviderCatalogResponse {
        installation,
        catalog,
        source: "verified_declarative_snapshot",
    })
}

#[tauri::command]
pub async fn discover_provider_catalog(
    request: Selection,
) -> Result<ProviderCatalogResponse, String> {
    check_profile()?;
    tauri::async_runtime::spawn_blocking(move || discover_and_acquire(request))
        .await
        .map_err(|_| "Provider catalogue metadata could not be verified".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wsl_selection_and_unknown_request_fields_are_guarded() {
        let installation = Installation {
            runtime: Runtime::Wsl {
                distribution: "Selected Ubuntu".into(),
            },
            node: "/usr/bin/node".into(),
            package: "/tmp/provider package".into(),
            entry: "/tmp/provider package/cli.js".into(),
            name: "@juspay/neurolink".into(),
            version: "13.20.6".into(),
        };
        let command = build_wsl_snapshot_command(&installation).unwrap();
        let args: Vec<_> = command
            .get_args()
            .map(|arg| arg.to_string_lossy())
            .collect();
        assert_eq!(
            &args[..7],
            [
                "--distribution",
                "Selected Ubuntu",
                "--exec",
                "/usr/bin/env",
                "-i",
                "PATH=/usr/bin:/bin",
                "/usr/bin/node"
            ]
        );
        assert_eq!(args[11], "/tmp/provider package");
        let request = serde_json::json!({
            "runtime": {"kind": "windows_native"}, "node": "private", "package": "private", "args": ["private"]
        });
        assert!(serde_json::from_value::<Selection>(request).is_err());
    }

    #[test]
    #[ignore = "opt-in: explicit local public package and trusted Node, no SDK import"]
    fn selected_public_catalogue_has_no_sdk_or_profile_writes() {
        let node = std::env::var("NEUROLINK_CATALOG_NODE").expect("explicit Node required");
        let package =
            std::env::var("NEUROLINK_CATALOG_PACKAGE").expect("explicit package required");
        let runtime = if cfg!(windows) {
            Runtime::WindowsNative
        } else {
            Runtime::LinuxNative
        };
        let selection = Selection {
            runtime,
            node,
            package,
        };
        let response =
            tauri::async_runtime::block_on(discover_provider_catalog(selection)).unwrap();
        assert_eq!(response.catalog.providers.len(), 117);
        assert_eq!(response.source, "verified_declarative_snapshot");
        let json = serde_json::to_value(&response).unwrap();
        assert_eq!(json["installation"].as_object().unwrap().len(), 6);
        assert!(
            json["catalog"]["providers"]
                .as_array()
                .unwrap()
                .iter()
                .all(|item| item.get("api_key").is_none())
        );
        println!(
            "PROVIDER_CATALOG_JSON:{}",
            serde_json::to_string(&response).unwrap()
        );
        println!("Verified 117 selected declarative provider contracts");
    }
}
