//! Pinned artifact provenance and runtime hash verification.
//!
//! The service reports the actual SHA-256 of every SBF it loads and whether it
//! matches the pinned value recorded when the deployment was verified.

use std::fs;
use std::path::{Path, PathBuf};

use phoenix_rise_litesvm_test::SdkLocalnetProgramPaths;
use sha2::{Digest, Sha256};
use tetherline_litesvm::{runtime_program_paths, tetherline_program_so_path};

use crate::dto::{ArtifactInfoDto, FixtureInfoDto, VersionsDto};

pub const TETHERLINE_PROGRAM_ID: &str = "D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf";
pub const PHOENIX_PROGRAM_ID: &str = "EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih";
pub const EMBER_PROGRAM_ID: &str = "EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy";
pub const HAWKEYE_PROGRAM_ID: &str = "RiSeVw3ZjNfsaXPRb4mgaqYaEEt41pNNJoDvVh7pgQj";

pub const TETHERLINE_SHA256: &str =
    "2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f";
pub const PHOENIX_ETERNAL_SHA256: &str =
    "302004ae6d89b08f905ecda265d3fca77ed43ab30475396c150b3b70b91162f4";
pub const EMBER_SHA256: &str = "cbf33bb02b0f6b30dcc8083e80ee7e3e9565647236b084074fc754aa6753ded0";
pub const HAWKEYE_SHA256: &str = "20ce7b3580d8ead7000778c7f1622c9d1e4df0525e68b39bb34ff6822795dd84";

pub const FIXTURE_NAME: &str = "default-localnet.json";
pub const FIXTURE_COMMIT: &str = "930d60041906c64eb388d74dfdccb1fe70138db6";
pub const FIXTURE_SHA256: &str = "20c1b873dae14b356ec0adf61ebf409f96e4a2948125ebf32a19c1347605f21f";
pub const FIXTURE_SOURCE: &str = "phoenix-rise-litesvm-test 0.14.0 / rise-public rust/litesvm-test/test-fixtures/default-localnet.json";

#[derive(Clone, Debug)]
pub struct ArtifactSet {
    pub program_paths: SdkLocalnetProgramPaths,
    pub tetherline_so: PathBuf,
    pub artifacts: Vec<ArtifactInfoDto>,
}

impl ArtifactSet {
    pub fn resolve() -> Result<Self, String> {
        let program_paths = runtime_program_paths()?;
        let tetherline_so = tetherline_program_so_path();
        if !tetherline_so.exists() {
            return Err(format!(
                "missing TETHERLINE SBF artifact at {}; build it with cargo build-sbf or set TETHERLINE_PROGRAM_SO",
                tetherline_so.display()
            ));
        }
        let hawkeye = program_paths
            .hawkeye
            .as_ref()
            .ok_or_else(|| "Hawkeye artifact path is missing".to_string())?;

        let entries = [
            (
                "Phoenix Eternal",
                PHOENIX_PROGRAM_ID,
                program_paths.phoenix_eternal.as_path(),
                PHOENIX_ETERNAL_SHA256,
            ),
            (
                "Ember",
                EMBER_PROGRAM_ID,
                program_paths.ember.as_path(),
                EMBER_SHA256,
            ),
            (
                "Hawkeye",
                HAWKEYE_PROGRAM_ID,
                hawkeye.as_path(),
                HAWKEYE_SHA256,
            ),
            (
                "TETHERLINE",
                TETHERLINE_PROGRAM_ID,
                tetherline_so.as_path(),
                TETHERLINE_SHA256,
            ),
        ];

        let mut artifacts = Vec::with_capacity(entries.len());
        for (name, program_id, path, expected) in entries {
            artifacts.push(inspect_artifact(name, program_id, path, expected)?);
        }

        Ok(Self {
            program_paths,
            tetherline_so,
            artifacts,
        })
    }

    pub fn fixture() -> FixtureInfoDto {
        FixtureInfoDto {
            name: FIXTURE_NAME.to_string(),
            source: FIXTURE_SOURCE.to_string(),
            commit: FIXTURE_COMMIT.to_string(),
            sha256: FIXTURE_SHA256.to_string(),
        }
    }

    pub fn versions() -> VersionsDto {
        VersionsDto {
            solana_cli: "4.3.0".to_string(),
            cargo_build_sbf: "4.4.0".to_string(),
            rustc: "1.100.0".to_string(),
            cargo: "1.100.0".to_string(),
            phoenix_rise: "0.14.0".to_string(),
            litesvm: "0.16.0".to_string(),
            sandbox: env!("CARGO_PKG_VERSION").to_string(),
        }
    }

    pub fn mismatches(&self) -> Vec<String> {
        self.artifacts
            .iter()
            .filter(|artifact| !artifact.matches_expected)
            .map(|artifact| {
                format!(
                    "{} sha256={} expected={}",
                    artifact.name, artifact.sha256, artifact.expected_sha256
                )
            })
            .collect()
    }
}

fn inspect_artifact(
    name: &str,
    program_id: &str,
    path: &Path,
    expected_sha256: &str,
) -> Result<ArtifactInfoDto, String> {
    let metadata = fs::metadata(path)
        .map_err(|error| format!("cannot stat {name} at {}: {error}", path.display()))?;
    let sha256 = sha256_file(path)?;
    Ok(ArtifactInfoDto {
        name: name.to_string(),
        program_id: program_id.to_string(),
        file: path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("unknown")
            .to_string(),
        bytes: metadata.len(),
        matches_expected: sha256 == expected_sha256,
        sha256,
        expected_sha256: expected_sha256.to_string(),
    })
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let bytes =
        fs::read(path).map_err(|error| format!("cannot read {}: {error}", path.display()))?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    Ok(hex::encode(hasher.finalize()))
}
