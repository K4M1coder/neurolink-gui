use std::path::{Path, PathBuf};

pub(crate) fn active() -> bool {
    cfg!(all(windows, debug_assertions)) && option_env!("NEUROLINK_GUI_TEST_PROFILE").is_some()
}

pub(crate) fn prepare() -> Result<Option<PathBuf>, String> {
    let Some(root) = option_env!("NEUROLINK_GUI_TEST_PROFILE") else {
        return Ok(None);
    };
    #[cfg(all(windows, debug_assertions))]
    {
        let root = PathBuf::from(root);
        create_profile(&root)?;
        apply_environment(&root)?;
        Ok(Some(root))
    }
    #[cfg(not(all(windows, debug_assertions)))]
    {
        let _ = root;
        Err("Native test profiles require a Windows debug build".into())
    }
}

pub(crate) fn check_native(distro: Option<&str>) -> Result<(), String> {
    if active() && distro.is_some() {
        Err("WSL is unavailable in an isolated native test profile".into())
    } else {
        Ok(())
    }
}

pub(crate) fn check_path(path: &Path) -> Result<(), String> {
    #[cfg(all(windows, debug_assertions))]
    if let Some(root) = option_env!("NEUROLINK_GUI_TEST_PROFILE") {
        return ensure_inside(Path::new(root), path);
    }
    let _ = path;
    Ok(())
}

#[cfg(all(windows, debug_assertions))]
const NETWORK_BLOCK: &str = r#"const deny = () => { throw new Error('Outbound network disabled in isolated NeuroLink GUI tests'); };
require('node:net').Socket.prototype.connect = deny;
require('node:dgram').Socket.prototype.send = deny;
globalThis.fetch = deny;
"#;

#[cfg(all(windows, debug_assertions))]
fn ordinary_path(path: &Path, directory: bool) -> Result<(), String> {
    use std::os::windows::fs::MetadataExt;
    let metadata = std::fs::symlink_metadata(path).map_err(|error| error.to_string())?;
    if metadata.file_attributes()
        & windows_sys::Win32::Storage::FileSystem::FILE_ATTRIBUTE_REPARSE_POINT
        != 0
        || metadata.is_dir() != directory
        || (!directory && !metadata.is_file())
    {
        return Err(
            "Native test paths must be ordinary files and directories without links".into(),
        );
    }
    Ok(())
}

#[cfg(all(windows, debug_assertions))]
fn bootstrap_file(path: &Path, content: &[u8]) -> Result<(), String> {
    use std::io::Write;
    match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
    {
        Ok(mut file) => file.write_all(content).map_err(|error| error.to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
            verify_bootstrap_file(path, content)
        }
        Err(error) => Err(error.to_string()),
    }
}

#[cfg(all(windows, debug_assertions))]
fn verify_bootstrap_file(path: &Path, content: &[u8]) -> Result<(), String> {
    ordinary_path(path, false)?;
    if std::fs::metadata(path)
        .map_err(|error| error.to_string())?
        .len()
        != content.len() as u64
        || std::fs::read(path).map_err(|error| error.to_string())? != content
    {
        return Err(
            "Native test bootstrap file changed; preserving it and refusing startup".into(),
        );
    }
    Ok(())
}

#[cfg(all(windows, debug_assertions))]
fn create_profile(root: &Path) -> Result<(), String> {
    use std::path::{Component, Prefix};
    let mut components = root.components();
    let drive = match components.next() {
        Some(Component::Prefix(prefix)) => match prefix.kind() {
            Prefix::Disk(drive) => drive,
            _ => return Err("Use an absolute local test directory below the drive root".into()),
        },
        _ => return Err("Use an absolute local test directory below the drive root".into()),
    };
    if components.next() != Some(Component::RootDir)
        || root.file_name().is_none()
        || components.any(|part| !matches!(part, Component::Normal(_)))
    {
        return Err("Use an absolute local test directory below the drive root".into());
    }
    let drive: Vec<u16> = format!("{}:\\", drive as char)
        .encode_utf16()
        .chain([0])
        .collect();
    if unsafe { windows_sys::Win32::Storage::FileSystem::GetDriveTypeW(drive.as_ptr()) }
        != windows_sys::Win32::System::WindowsProgramming::DRIVE_FIXED
    {
        return Err("Native test profiles require a local fixed drive".into());
    }
    for ancestor in root.ancestors().skip(1) {
        ordinary_path(ancestor, true)?;
    }
    let marker = root.join(".neurolink-gui-test-profile");
    let marker_content = b"NeuroLink GUI isolated native test profile v1\n";
    match std::fs::create_dir(root) {
        Ok(()) => bootstrap_file(&marker, marker_content)?,
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
            ordinary_path(root, true)?;
            verify_bootstrap_file(&marker, marker_content)?;
        }
        Err(error) => return Err(error.to_string()),
    }
    for directory in [
        "home",
        "home\\roaming",
        "home\\local",
        "project",
        "temp",
        "app",
        "npm-prefix",
        "npm-cache",
    ] {
        let directory = root.join(directory);
        match std::fs::create_dir(&directory) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                ordinary_path(&directory, true)?
            }
            Err(error) => return Err(error.to_string()),
        }
    }
    bootstrap_file(&root.join("home").join(".npmrc"), b"")?;
    bootstrap_file(&root.join("network-block.cjs"), NETWORK_BLOCK.as_bytes())
}

#[cfg(all(windows, debug_assertions))]
fn apply_environment(root: &Path) -> Result<(), String> {
    const KEEP: &[&str] = &[
        "PATH",
        "SYSTEMROOT",
        "WINDIR",
        "COMSPEC",
        "SYSTEMDRIVE",
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
        "PROGRAMW6432",
        "PROCESSOR_ARCHITECTURE",
        "NUMBER_OF_PROCESSORS",
    ];
    let remove: Vec<_> = std::env::vars_os()
        .map(|(key, _)| key)
        .filter(|key| !KEEP.contains(&key.to_string_lossy().to_ascii_uppercase().as_str()))
        .collect();
    // Windows environment updates are thread-safe; this mode is never enabled on Unix.
    unsafe {
        for key in remove {
            std::env::remove_var(key);
        }
        for (key, path) in [
            ("HOME", "home"),
            ("USERPROFILE", "home"),
            ("APPDATA", "home\\roaming"),
            ("LOCALAPPDATA", "home\\local"),
            ("TEMP", "temp"),
            ("TMP", "temp"),
            ("NPM_CONFIG_PREFIX", "npm-prefix"),
            ("NPM_CONFIG_CACHE", "npm-cache"),
            ("NPM_CONFIG_USERCONFIG", "home\\.npmrc"),
            ("NPM_CONFIG_GLOBALCONFIG", "home\\.npmrc"),
        ] {
            std::env::set_var(key, root.join(path));
        }
        let preload = root
            .join("network-block.cjs")
            .display()
            .to_string()
            .replace('\\', "\\\\");
        std::env::set_var("NODE_OPTIONS", format!("--require \"{preload}\""));
    }
    std::env::set_current_dir(root.join("project")).map_err(|error| error.to_string())
}

#[cfg(all(windows, debug_assertions))]
fn ensure_inside(root: &Path, path: &Path) -> Result<(), String> {
    let root = std::fs::canonicalize(root).map_err(|error| error.to_string())?;
    let path = std::fs::canonicalize(path).map_err(|error| error.to_string())?;
    if path.starts_with(root) {
        Ok(())
    } else {
        Err("The requested path is outside the isolated native test profile".into())
    }
}

#[cfg(all(test, windows, debug_assertions))]
mod tests {
    use super::*;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::process::Command;

    struct Fixture(PathBuf);

    impl Fixture {
        fn new() -> Self {
            let path =
                std::env::temp_dir().join(format!("neurolink profile {}", uuid::Uuid::new_v4()));
            fs::create_dir(&path).unwrap();
            Self(path)
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.0).unwrap();
        }
    }

    #[test]
    fn refuses_unmarked_existing_directory_without_changes() {
        let fixture = Fixture::new();
        fs::write(fixture.0.join("sentinel"), "synthetic original").unwrap();
        assert!(create_profile(&fixture.0).is_err());
        assert_eq!(fs::read_dir(&fixture.0).unwrap().count(), 1);
        assert_eq!(
            fs::read_to_string(fixture.0.join("sentinel")).unwrap(),
            "synthetic original"
        );
    }

    #[test]
    fn reuses_owned_profile_but_refuses_changed_bootstrap() {
        let fixture = Fixture::new();
        let root = fixture.0.join("profile with spaces");
        create_profile(&root).unwrap();
        fs::write(root.join("project").join("sentinel"), "keep").unwrap();
        create_profile(&root).unwrap();
        assert_eq!(
            fs::read_to_string(root.join("project").join("sentinel")).unwrap(),
            "keep"
        );
        fs::write(root.join("network-block.cjs"), "synthetic changed").unwrap();
        assert!(create_profile(&root).is_err());
        assert_eq!(
            fs::read_to_string(root.join("network-block.cjs")).unwrap(),
            "synthetic changed"
        );
    }

    #[test]
    fn refuses_paths_outside_profile_after_resolution() {
        let fixture = Fixture::new();
        let root = fixture.0.join("profile");
        create_profile(&root).unwrap();
        let foreign = fixture.0.join("foreign");
        fs::create_dir(&foreign).unwrap();
        assert!(ensure_inside(&root, &root.join("project")).is_ok());
        assert!(ensure_inside(&root, &foreign).is_err());
        assert!(
            ensure_inside(
                &root,
                &root.join("project").join("..").join("..").join("foreign")
            )
            .is_err()
        );
    }

    #[test]
    fn child_profile_removes_credentials_and_blocks_node_networking() {
        let fixture = Fixture::new();
        let root = fixture.0.join("profile with spaces");
        let node = std::env::split_paths(&std::env::var_os("PATH").unwrap())
            .map(|directory| directory.join("node.exe"))
            .find(|path| path.is_file())
            .unwrap();
        let mut command = Command::new(std::env::current_exe().unwrap());
        command
            .args([
                "--exact",
                "startup_profile::tests::process_fixture",
                "--nocapture",
            ])
            .env_clear()
            .env("SystemRoot", std::env::var_os("SystemRoot").unwrap())
            .env("PATH", std::env::var_os("PATH").unwrap())
            .env("NEUROLINK_PROFILE_FIXTURE_ROOT", &root)
            .env("NEUROLINK_PROFILE_FIXTURE_NODE", node)
            .env("OPENAI_API_KEY", "synthetic")
            .env("NEUROLINK_DOTENV", "synthetic override");
        let output = command.output().unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert_eq!(
            fs::read_to_string(root.join("project").join("verified")).unwrap(),
            "isolated"
        );
    }

    #[test]
    fn process_fixture() {
        let Some(root) = std::env::var_os("NEUROLINK_PROFILE_FIXTURE_ROOT") else {
            return;
        };
        let node = std::env::var_os("NEUROLINK_PROFILE_FIXTURE_NODE").unwrap();
        let root = PathBuf::from(root);
        create_profile(&root).unwrap();
        apply_environment(&root).unwrap();
        assert!(std::env::var_os("OPENAI_API_KEY").is_none());
        assert!(std::env::var_os("NEUROLINK_DOTENV").is_none());
        assert_eq!(std::env::var_os("HOME").unwrap(), root.join("home"));
        assert_eq!(std::env::var_os("USERPROFILE").unwrap(), root.join("home"));
        assert_eq!(std::env::current_dir().unwrap(), root.join("project"));
        let output = Command::new(node).args(["-e", r#"
            let blocked = false;
            try { new (require('node:net').Socket)().connect(); }
            catch (error) { blocked = error.message === 'Outbound network disabled in isolated NeuroLink GUI tests'; }
            if (!blocked || process.env.OPENAI_API_KEY) process.exit(1);
        "#]).output().unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        assert_eq!(
            std::env::var_os("NPM_CONFIG_USERCONFIG").unwrap(),
            root.join("home").join(".npmrc")
        );
        assert_eq!(
            std::env::var_os("NPM_CONFIG_PREFIX").unwrap(),
            root.join("npm-prefix")
        );
        assert_eq!(std::env::var_os("TEMP").unwrap(), root.join("temp"));
        fs::write(Path::new("verified"), "isolated").unwrap();
    }
}
