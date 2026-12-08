use crate::provider_contract::{ProviderCatalog, catalog_sources, read_provider_catalog};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::path::{Component, Path, PathBuf};

const REFERENCE_SHA256: &str = "107c24ac0a08ef48ae7ab70ac4c9f92e92f7740aa658d0322f304fa586910693";
const MANIFEST: &str = "package.json";
const INDEX: &str = "dist/providers/catalog/index.generated.js";
const DESCRIPTORS: &str = "dist/providers/rules/descriptors.json";
const MAX_SOURCE_FILE_BYTES: u64 = 256 * 1024;
const MAX_SOURCE_BYTES: usize = 4 * 1024 * 1024;
const FIXED_SOURCES: &[&str] = &[
    MANIFEST,
    INDEX,
    DESCRIPTORS,
    "dist/constants/enums.js",
    "dist/factories/providerDescriptors.js",
    "dist/providers/catalog/loader.js",
];
type SourceFiles = BTreeMap<String, Vec<u8>>;

fn source_text<'a>(files: &'a SourceFiles, path: &str) -> Result<&'a str, String> {
    std::str::from_utf8(files.get(path).ok_or("Missing package source")?)
        .map_err(|_| "Invalid UTF-8 package source".into())
}

fn open_source_file(path: &Path) -> Result<File, String> {
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(windows_sys::Win32::Storage::FileSystem::FILE_FLAG_OPEN_REPARSE_POINT);
    }
    let file = options
        .open(path)
        .map_err(|_| "Invalid or unsafe package source")?;
    let metadata = file
        .metadata()
        .map_err(|_| "Invalid or unsafe package source")?;
    if !metadata.is_file() || metadata.file_type().is_symlink() {
        return Err("Invalid or unsafe package source".into());
    }
    Ok(file)
}

fn read_source(root: &Path, name: &str) -> Result<Vec<u8>, String> {
    let relative = Path::new(name);
    if relative.as_os_str().is_empty()
        || relative
            .components()
            .any(|component| !matches!(component, Component::Normal(_)))
    {
        return Err("Invalid or unsafe package source".into());
    }
    let mut candidate = PathBuf::from(root);
    let components: Vec<_> = relative.components().collect();
    for (index, component) in components.iter().enumerate() {
        let Component::Normal(part) = component else {
            return Err("Invalid or unsafe package source".into());
        };
        candidate.push(part);
        let metadata =
            fs::symlink_metadata(&candidate).map_err(|_| "Invalid or unsafe package source")?;
        if metadata.file_type().is_symlink()
            || (index + 1 == components.len() && !metadata.file_type().is_file())
            || (index + 1 < components.len() && !metadata.file_type().is_dir())
        {
            return Err("Invalid or unsafe package source".into());
        }
    }
    let canonical = fs::canonicalize(&candidate).map_err(|_| "Invalid or unsafe package source")?;
    if !canonical.starts_with(root) || canonical == root {
        return Err("Invalid or unsafe package source".into());
    }
    let metadata = fs::metadata(&canonical).map_err(|_| "Invalid or unsafe package source")?;
    if !metadata.is_file() {
        return Err("Invalid or unsafe package source".into());
    }
    if metadata.len() > MAX_SOURCE_FILE_BYTES {
        return Err("Package source exceeds file size limit".into());
    }
    let mut file = open_source_file(&canonical)?;
    let opened = file
        .metadata()
        .map_err(|_| "Invalid or unsafe package source")?;
    if opened.len() > MAX_SOURCE_FILE_BYTES {
        return Err("Package source exceeds file size limit".into());
    }
    let capacity =
        usize::try_from(opened.len()).map_err(|_| "Package source exceeds file size limit")?;
    let mut bytes = Vec::with_capacity(capacity);
    file.by_ref()
        .take(MAX_SOURCE_FILE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Invalid or unsafe package source")?;
    if bytes.len() as u64 > MAX_SOURCE_FILE_BYTES {
        return Err("Package source exceeds file size limit".into());
    }
    let after = fs::canonicalize(&candidate).map_err(|_| "Invalid or unsafe package source")?;
    if after != canonical {
        return Err("Invalid or unsafe package source".into());
    }
    Ok(bytes)
}

fn read_sources(root: &Path) -> Result<SourceFiles, String> {
    let root = fs::canonicalize(root).map_err(|_| "Cannot access selected package directory")?;
    if !fs::metadata(&root)
        .map_err(|_| "Cannot access selected package directory")?
        .is_dir()
    {
        return Err("Invalid selected package directory".into());
    }
    let mut files = SourceFiles::new();
    let mut total = 0usize;
    for name in FIXED_SOURCES {
        let bytes = read_source(&root, name)?;
        total = total
            .checked_add(bytes.len())
            .filter(|size| *size <= MAX_SOURCE_BYTES)
            .ok_or("Package source snapshot exceeded its size limit")?;
        std::str::from_utf8(&bytes).map_err(|_| "Invalid UTF-8 package source")?;
        files.insert((*name).into(), bytes);
    }
    for source in catalog_sources(source_text(&files, MANIFEST)?, source_text(&files, INDEX)?)? {
        let name = format!("dist/providers/catalog/{}.json", source.id);
        let bytes = read_source(&root, &name)?;
        total = total
            .checked_add(bytes.len())
            .filter(|size| *size <= MAX_SOURCE_BYTES)
            .ok_or("Package source snapshot exceeded its size limit")?;
        std::str::from_utf8(&bytes).map_err(|_| "Invalid UTF-8 package source")?;
        files.insert(name, bytes);
    }
    Ok(files)
}

fn reference_digest_matches(files: &SourceFiles) -> bool {
    let mut hasher = Sha256::new();
    for (name, bytes) in files {
        hasher.update((name.len() as u64).to_be_bytes());
        hasher.update(name.as_bytes());
        hasher.update((bytes.len() as u64).to_be_bytes());
        hasher.update(bytes);
    }
    format!("{:x}", hasher.finalize()) == REFERENCE_SHA256
}

fn parse_sources(files: &SourceFiles) -> Result<ProviderCatalog, String> {
    let manifest = source_text(files, MANIFEST)?;
    let index = source_text(files, INDEX)?;
    let mut catalog = BTreeMap::new();
    for source in catalog_sources(manifest, index)? {
        let path = format!("dist/providers/catalog/{}.json", source.id);
        catalog.insert(source.id, source_text(files, &path)?.to_string());
    }
    read_provider_catalog(manifest, index, source_text(files, DESCRIPTORS)?, &catalog)
}

pub fn acquire_provider_catalog(package: &Path) -> Result<ProviderCatalog, String> {
    if !package.is_absolute() {
        return Err("Package path must be absolute".into());
    }
    let package =
        fs::canonicalize(package).map_err(|_| "Cannot access selected package directory")?;
    let before = read_sources(&package)?;
    if !reference_digest_matches(&before) {
        return Err("Package sources differ from the observed 13.20.6 reference".into());
    }
    let catalog = parse_sources(&before)?;
    if before != read_sources(&package)? {
        return Err("Package sources changed during acquisition".into());
    }
    Ok(catalog)
}

pub(crate) fn acquire_from_snapshot(files: SourceFiles) -> Result<ProviderCatalog, String> {
    if !reference_digest_matches(&files) {
        return Err("Package sources differ from the observed 13.20.6 reference".into());
    }
    parse_sources(&files)
}

#[cfg(test)]
mod tests {
    use super::read_source;
    use std::fs;

    #[test]
    fn source_bounds_and_non_regular_paths_fail_privately() {
        let root = std::env::temp_dir().join(format!("provider-source-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).unwrap();
        fs::create_dir(root.join("directory")).unwrap();
        fs::write(root.join("large.json"), vec![b'x'; 256 * 1024 + 1]).unwrap();
        let canonical = fs::canonicalize(&root).unwrap();
        assert_eq!(
            read_source(&canonical, "../private").unwrap_err(),
            "Invalid or unsafe package source"
        );
        assert_eq!(
            read_source(&canonical, "directory").unwrap_err(),
            "Invalid or unsafe package source"
        );
        assert_eq!(
            read_source(&canonical, "large.json").unwrap_err(),
            "Package source exceeds file size limit"
        );
        fs::remove_file(root.join("large.json")).unwrap();
        fs::remove_dir(root.join("directory")).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
