use std::path::PathBuf;
use std::process::Command;

fn main() {
    let root = PathBuf::from(
        std::env::var_os("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR is required"),
    )
    .parent()
    .expect("project root is required")
    .to_path_buf();
    let output =
        PathBuf::from(std::env::var_os("OUT_DIR").expect("OUT_DIR is required")).join("sbom");
    let generator = root.join("scripts").join("sbom").join("generate.mjs");

    for path in [
        root.join("pnpm-lock.yaml"),
        root.join("src-tauri").join("Cargo.lock"),
        root.join("src-tauri").join("Cargo.toml"),
        generator.clone(),
        root.join("scripts").join("sbom").join("syft.yaml"),
        output.join("javascript.cdx.json"),
        output.join("rust.cdx.json"),
    ] {
        println!("cargo:rerun-if-changed={}", path.display());
    }
    println!("cargo:rerun-if-env-changed=SYFT_BINARY");
    for name in ["javascript.cdx.json", "rust.cdx.json"] {
        match std::fs::remove_file(output.join(name)) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => {
                panic!("SBOM generation failed: cannot remove previous inventory: {error}")
            }
        }
    }
    let status = Command::new("node")
        .arg(generator)
        .arg(&output)
        .current_dir(root)
        .status()
        .expect("SBOM generation failed: Node.js could not be started");
    assert!(
        status.success(),
        "SBOM generation failed: generator exited with {status}"
    );
    println!("cargo:warning=SBOM inventories: {}", output.display());

    tauri_build::build()
}
