use std::{
    env,
    fmt::Write,
    fs::{self, File},
    io::{self, BufReader, Read},
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, anyhow, ensure};
use sha2::{Digest, Sha256};

use crate::catalog::{ModelFile, ModelSet};

const MODEL_DIRECTORY: &str = "KIRIDASHI_MODEL_DIR";
const HOST: &str = "https://huggingface.co";
const CHECKED: &str = "checked";

fn directory() -> Result<PathBuf> {
    env::var_os(MODEL_DIRECTORY)
        .map(PathBuf::from)
        .ok_or_else(|| anyhow!("{MODEL_DIRECTORY} is not set"))
}

fn digest_of(path: &Path) -> Result<String> {
    let mut reader = BufReader::with_capacity(1 << 20, File::open(path)?);
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; 1 << 20];
    loop {
        let count = reader.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        hasher.update(&buffer[..count]);
    }
    let mut digest = String::new();
    for byte in hasher.finalize() {
        write!(digest, "{byte:02x}")?;
    }
    Ok(digest)
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".");
    name.push(suffix);
    PathBuf::from(name)
}

fn download(url: &str, target: &Path) -> Result<()> {
    eprintln!("downloading {url}");
    let mut response = ureq::get(url)
        .call()
        .with_context(|| format!("cannot download {url}"))?;
    let mut file = File::create(target)?;
    io::copy(&mut response.body_mut().as_reader(), &mut file)?;
    file.sync_all()?;
    Ok(())
}

fn resolve_in(directory: &Path, model: &ModelFile) -> Result<PathBuf> {
    let path = directory.join(model.saved_as);
    let mark = with_suffix(&path, CHECKED);
    if path.exists() && fs::read_to_string(&mark).is_ok_and(|digest| digest == model.sha256) {
        return Ok(path);
    }
    if !path.exists() {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let part = with_suffix(&path, &format!("{}.part", std::process::id()));
        let url = format!(
            "{HOST}/{}/resolve/{}/{}",
            model.repository, model.revision, model.path
        );
        download(&url, &part)?;
        fs::rename(&part, &path)?;
    }
    let digest = digest_of(&path)?;
    if digest != model.sha256 {
        fs::remove_file(&path)?;
    }
    ensure!(
        digest == model.sha256,
        "{} does not match its SHA-256",
        model.saved_as
    );
    fs::write(&mark, digest)?;
    Ok(path)
}

pub fn resolve(model: &ModelFile) -> Result<PathBuf> {
    resolve_in(&directory()?, model)
}

pub fn resolve_set(set: &ModelSet) -> Result<PathBuf> {
    let directory = directory()?.join(set.directory);
    for &(sha256, path) in set.files {
        let file = ModelFile {
            repository: set.repository,
            revision: set.revision,
            path,
            saved_as: path,
            sha256,
        };
        resolve_in(&directory, &file)?;
    }
    Ok(directory)
}

#[cfg(test)]
mod tests {
    use super::resolve_in;
    use crate::catalog::ModelFile;

    const SMALL: ModelFile = ModelFile {
        repository: "nobody/nothing",
        revision: "main",
        path: "small.bin",
        saved_as: "small.bin",
        sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    };

    #[test]
    fn uses_a_saved_model_that_matches() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        std::fs::write(directory.path().join("small.bin"), "abc")?;
        assert!(resolve_in(directory.path(), &SMALL)?.exists());
        assert!(directory.path().join("small.bin.checked").exists());
        Ok(())
    }

    #[test]
    fn throws_away_a_model_that_was_changed() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        std::fs::write(directory.path().join("small.bin"), "abd")?;
        assert!(resolve_in(directory.path(), &SMALL).is_err());
        assert!(!directory.path().join("small.bin").exists());
        Ok(())
    }
}
