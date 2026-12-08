use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderSourceKind {
    Descriptor,
    CatalogChat,
    CatalogDecide,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CatalogSource {
    pub id: String,
    pub kind: ProviderSourceKind,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum EnvironmentAlternative {
    Single(String),
    Together(Vec<String>),
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EnvironmentContract {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub api_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fallbacks: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub extra_required: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub extra_required_fallbacks: Option<Vec<EnvironmentAlternative>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub extra_required_credential_fields: Option<BTreeMap<String, String>>,
    #[serde(rename = "baseURL", skip_serializing_if = "Option::is_none")]
    pub base_url: Option<String>,
    #[serde(rename = "baseURLFallbacks", skip_serializing_if = "Option::is_none")]
    pub base_url_fallbacks: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model_fallbacks: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub optional: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProviderContract {
    pub id: String,
    pub display_name: Option<String>,
    pub aliases: Vec<String>,
    pub source_kind: ProviderSourceKind,
    pub credentials_key: String,
    pub env_vars: EnvironmentContract,
    pub wire: Option<String>,
    pub local_runtime: bool,
    pub inference_kinds: Option<Vec<String>>,
    pub credentials_resolved_externally: bool,
    pub notes: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProviderCatalog {
    pub package_version: String,
    pub providers: Vec<ProviderContract>,
}

#[derive(Deserialize)]
struct Manifest {
    name: String,
    version: String,
}

#[derive(Deserialize)]
struct Descriptors {
    descriptors: Vec<Descriptor>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Descriptor {
    name: String,
    aliases: Vec<String>,
    credentials_key: String,
    env_vars: EnvironmentContract,
    wire: Option<String>,
    local_runtime: bool,
    inference_kinds: Option<Vec<String>>,
    #[serde(default)]
    credentials_resolved_externally: bool,
    #[serde(default)]
    notes: BTreeMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CatalogEntry {
    id: String,
    display_name: String,
    aliases: Vec<String>,
    credentials_key: Option<String>,
    wire: CatalogWire,
    decide: Option<Decide>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CatalogWire {
    env_overrides: Option<BTreeMap<String, String>>,
    api_key_fallback_env_vars: Option<Vec<String>>,
    #[serde(rename = "baseURLTemplate")]
    base_url_template: Option<String>,
    extra_credentials: Option<Vec<String>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Decide {
    #[serde(default, rename = "baseURLRequired")]
    base_url_required: bool,
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.split('-').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

fn checked_manifest(text: &str) -> Result<Manifest, String> {
    let manifest: Manifest = serde_json::from_str(text).map_err(|_| "Invalid package manifest")?;
    if manifest.name != "@juspay/neurolink" || manifest.version != "13.20.6" {
        return Err("Unsupported NeuroLink package or version".into());
    }
    Ok(manifest)
}

fn generated_ids(index: &str, name: &str) -> Result<Vec<String>, String> {
    let marker = format!("export const {name} = [");
    let mut sections = index.split(&marker);
    sections.next();
    let body = sections.next().ok_or("Missing generated catalog roster")?;
    if sections.next().is_some() {
        return Err("Duplicate generated catalog roster".into());
    }
    let body = body
        .split_once("];")
        .ok_or("Incomplete generated catalog roster")?
        .0;
    body.lines()
        .filter(|line| !line.trim().is_empty())
        .map(|line| {
            let line = line.trim().strip_suffix(',').unwrap_or(line.trim());
            let id: String =
                serde_json::from_str(line).map_err(|_| "Invalid generated catalog identifier")?;
            if !valid_id(&id) {
                return Err("Invalid generated catalog identifier".into());
            }
            Ok(id)
        })
        .collect()
}

pub fn catalog_sources(manifest: &str, index: &str) -> Result<Vec<CatalogSource>, String> {
    checked_manifest(manifest)?;
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for (name, kind) in [
        ("CATALOG_PROVIDER_IDS", ProviderSourceKind::CatalogChat),
        (
            "DECIDE_CATALOG_PROVIDER_IDS",
            ProviderSourceKind::CatalogDecide,
        ),
    ] {
        for id in generated_ids(index, name)? {
            if !seen.insert(id.clone()) {
                return Err("Duplicate catalog identifier".into());
            }
            result.push(CatalogSource {
                id,
                kind: kind.clone(),
            });
        }
    }
    if result.is_empty() {
        return Err("Empty generated catalog roster".into());
    }
    Ok(result)
}

fn camel_case(id: &str) -> String {
    let mut parts = id.split('-');
    let mut output = parts.next().unwrap_or_default().to_string();
    for part in parts {
        let mut chars = part.chars();
        if let Some(first) = chars.next() {
            output.push(first.to_ascii_uppercase());
        }
        output.extend(chars);
    }
    output
}

fn catalog_env(entry: &CatalogEntry, kind: &str) -> String {
    if let Some(value) = entry
        .wire
        .env_overrides
        .as_ref()
        .and_then(|values| values.get(kind))
    {
        if !value.is_empty() {
            return value.clone();
        }
    }
    let suffix = match kind {
        "apiKey" => "API_KEY",
        "baseURL" => "BASE_URL",
        _ => "MODEL",
    };
    format!(
        "{}_{}",
        entry.id.to_ascii_uppercase().replace('-', "_"),
        suffix
    )
}

fn extra_credential_env(id: &str, field: &str) -> String {
    let mut suffix = String::new();
    for ch in field.chars() {
        if ch.is_ascii_uppercase() {
            suffix.push('_');
        }
        suffix.push(ch.to_ascii_uppercase());
    }
    format!("{}_{}", id.to_ascii_uppercase().replace('-', "_"), suffix)
}

fn catalog_contract(
    entry: CatalogEntry,
    kind: ProviderSourceKind,
) -> Result<ProviderContract, String> {
    let decide = kind == ProviderSourceKind::CatalogDecide;
    if decide != entry.decide.is_some() {
        return Err("Catalog source type does not match generated roster".into());
    }
    let mut env_vars = EnvironmentContract {
        api_key: Some(catalog_env(&entry, "apiKey")),
        model: Some(catalog_env(&entry, "model")),
        fallbacks: entry
            .wire
            .api_key_fallback_env_vars
            .clone()
            .filter(|values| !values.is_empty()),
        ..Default::default()
    };
    if !decide
        && entry
            .wire
            .base_url_template
            .as_ref()
            .is_some_and(|value| !value.is_empty())
    {
        let extra = entry
            .wire
            .extra_credentials
            .as_ref()
            .and_then(|values| values.first())
            .map(String::as_str)
            .unwrap_or("accountId");
        env_vars.extra_required = Some(vec![extra_credential_env(&entry.id, extra)]);
    } else {
        let base = catalog_env(&entry, "baseURL");
        if entry
            .decide
            .as_ref()
            .is_some_and(|value| value.base_url_required)
        {
            env_vars.extra_required = Some(vec![base.clone()]);
        }
        env_vars.base_url = Some(base);
    }
    Ok(ProviderContract {
        credentials_key: entry
            .credentials_key
            .unwrap_or_else(|| camel_case(&entry.id)),
        id: entry.id,
        display_name: Some(entry.display_name),
        aliases: entry.aliases,
        source_kind: kind,
        env_vars,
        wire: (!decide).then(|| "openai-chat".into()),
        local_runtime: false,
        inference_kinds: decide.then(|| vec!["decide".into()]),
        credentials_resolved_externally: false,
        notes: BTreeMap::new(),
    })
}

pub fn read_provider_catalog(
    manifest: &str,
    index: &str,
    descriptors: &str,
    catalog_files: &BTreeMap<String, String>,
) -> Result<ProviderCatalog, String> {
    let sources = catalog_sources(manifest, index)?;
    let manifest = checked_manifest(manifest)?;
    if sources.len() != catalog_files.len() {
        return Err("Missing or unexpected catalog source files".into());
    }
    let descriptors: Descriptors =
        serde_json::from_str(descriptors).map_err(|_| "Invalid descriptor source")?;
    if descriptors.descriptors.is_empty() {
        return Err("Empty descriptor source".into());
    }
    let mut seen = HashSet::new();
    let mut providers = Vec::new();
    for item in descriptors.descriptors {
        if !valid_id(&item.name) || !seen.insert(item.name.clone()) {
            return Err("Invalid or duplicate provider identifier".into());
        }
        providers.push(ProviderContract {
            id: item.name,
            display_name: None,
            aliases: item.aliases,
            source_kind: ProviderSourceKind::Descriptor,
            credentials_key: item.credentials_key,
            env_vars: item.env_vars,
            wire: item.wire,
            local_runtime: item.local_runtime,
            inference_kinds: item.inference_kinds,
            credentials_resolved_externally: item.credentials_resolved_externally,
            notes: item.notes,
        });
    }
    for source in sources {
        let text = catalog_files
            .get(&source.id)
            .ok_or("Missing catalog source file")?;
        let entry: CatalogEntry =
            serde_json::from_str(text).map_err(|_| "Invalid catalog source file")?;
        if entry.id != source.id || !seen.insert(entry.id.clone()) {
            return Err("Mismatched or duplicate provider identifier".into());
        }
        providers.push(catalog_contract(entry, source.kind)?);
    }
    Ok(ProviderCatalog {
        package_version: manifest.version,
        providers,
    })
}
