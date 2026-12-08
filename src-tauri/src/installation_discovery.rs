use serde::{Deserialize, Serialize};
use std::io;
use std::path::Path;
use std::process::{Command, Output};

const PROBE: &str = include_str!("installation_probe.js");

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Runtime {
    WindowsNative,
    LinuxNative,
    Wsl { distribution: String },
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Selection {
    pub runtime: Runtime,
    pub node: String,
    pub package: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Installation {
    pub runtime: Runtime,
    pub node: String,
    pub package: String,
    pub entry: String,
    pub name: String,
    pub version: String,
}

#[derive(Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum Outcome {
    Found(Installation),
    Missing { message: String },
    Unsupported { message: String },
    Error { message: String },
}

#[derive(Deserialize)]
#[serde(tag = "status", rename_all = "snake_case", deny_unknown_fields)]
enum Probe {
    Found {
        node: String,
        package: String,
        entry: String,
        name: String,
        version: String,
    },
    Missing { message: String },
    Error { message: String },
}

fn error(message: &str) -> Outcome {
    Outcome::Error { message: message.into() }
}

pub(crate) fn build_command(selection: &Selection) -> Result<Command, Outcome> {
    let platform = match &selection.runtime {
        Runtime::WindowsNative if cfg!(windows) => "win32",
        Runtime::LinuxNative if cfg!(target_os = "linux") => "linux",
        Runtime::Wsl { distribution } if cfg!(windows) => {
            if distribution.trim().is_empty() || distribution.starts_with('-') || distribution.contains('\0') {
                return Err(error("Invalid WSL distribution"));
            }
            "linux"
        }
        _ => return Err(Outcome::Unsupported { message: "Runtime is unsupported on this host".into() }),
    };
    let absolute = |value: &str| {
        !value.contains('\0') && if platform == "linux" {
            value.starts_with('/')
        } else {
            Path::new(value).is_absolute()
        }
    };
    if !absolute(&selection.node) || !absolute(&selection.package) {
        return Err(error("Absolute runtime paths are required"));
    }
    let node_name = if platform == "linux" {
        selection.node.rsplit('/').next().unwrap_or("")
    } else {
        Path::new(&selection.node).file_name().and_then(|name| name.to_str()).unwrap_or("")
    };
    if !node_name.eq_ignore_ascii_case(if platform == "win32" { "node.exe" } else { "node" }) {
        return Err(error("Selected executable must be Node"));
    }
    let mut command = match &selection.runtime {
        Runtime::Wsl { distribution } => {
            let mut command = Command::new("wsl.exe");
            command.args(["--distribution", distribution, "--exec", "/usr/bin/env", "-i", &selection.node]);
            command
        }
        _ => Command::new(&selection.node),
    };
    command.env_clear();
    for name in ["PATH", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE"] {
        if let Some(value) = std::env::var_os(name) {
            command.env(name, value);
        }
    }
    command.env_remove("NODE_OPTIONS").env_remove("NODE_PATH")
        .args(["-e", PROBE, &selection.node, &selection.package, platform]);
    Ok(command)
}

pub(crate) fn interpret(runtime: &Runtime, output: io::Result<Output>) -> Outcome {
    let output = match output {
        Ok(output) if output.status.success() => output,
        Ok(_) => return error("Installation probe exited unsuccessfully"),
        Err(e) if e.kind() == io::ErrorKind::NotFound && !matches!(runtime, Runtime::Wsl { .. }) =>
            return Outcome::Missing { message: "Selected Node was not found".into() },
        Err(_) => return error("Installation probe could not be started"),
    };
    let probe = match serde_json::from_slice::<Probe>(&output.stdout) {
        Ok(probe) => probe,
        Err(_) => return error("Invalid installation probe response"),
    };
    match probe {
        Probe::Found { node, package, entry, name, version }
            if !node.is_empty() && !package.is_empty() && !entry.is_empty()
                && name == "@juspay/neurolink" && !version.trim().is_empty() =>
            Outcome::Found(Installation { runtime: runtime.clone(), node, package, entry, name, version }),
        Probe::Found { .. } => error("Invalid installation probe response"),
        Probe::Missing { message } if message == "Installation inspection failed" =>
            Outcome::Missing { message: "Installation path not found".into() },
        Probe::Error { message } if message == "Installation inspection failed" =>
            error("Installation inspection failed"),
        _ => error("Invalid installation probe response"),
    }
}

pub fn discover(selection: &Selection) -> Outcome {
    match build_command(selection) {
        Ok(mut command) => interpret(&selection.runtime, command.output()),
        Err(outcome) => outcome,
    }
}
