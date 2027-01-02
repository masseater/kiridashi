use std::{path::Path, sync::OnceLock};

use anyhow::{Result, anyhow};
use ort::{
    environment::Environment,
    ep::ExecutionProviderDispatch,
    session::{Session, builder::SessionBuilder},
};

const THREADS: usize = 4;

static ENVIRONMENT: OnceLock<Environment> = OnceLock::new();

fn environment() -> Result<&'static Environment> {
    if let Some(environment) = ENVIRONMENT.get() {
        return Ok(environment);
    }
    let environment = ort::init().with_name("kiridashi").build()?;
    Ok(ENVIRONMENT.get_or_init(|| environment))
}

fn builder(threads: usize) -> Result<SessionBuilder> {
    Session::builder(environment()?)?
        .with_intra_threads(threads)
        .map_err(|error| anyhow!("{error}"))
}

#[cfg(feature = "cuda")]
fn providers() -> Vec<ExecutionProviderDispatch> {
    vec![ort::ep::CUDA::default().build().error_on_failure()]
}

#[cfg(not(feature = "cuda"))]
const fn providers() -> Vec<ExecutionProviderDispatch> {
    Vec::new()
}

pub fn load(path: &Path) -> Result<Session> {
    let mut builder = builder(THREADS)?
        .with_execution_providers(providers())
        .map_err(|error| anyhow!("{error}"))?;
    Ok(builder.commit_from_file(path)?)
}

pub fn load_on_cpu(path: &Path) -> Result<Session> {
    Ok(builder(1)?.commit_from_file(path)?)
}
