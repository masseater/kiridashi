use std::io::{Write, stdout};

use anyhow::Result;
use serde::Serialize;

use kiridashi_worker::protocol::WorkerStdoutEvent;

fn emit(event: &WorkerStdoutEvent) -> Result<()> {
    let mut line = serde_json::to_vec(event)?;
    line.push(b'\n');
    let mut output = stdout().lock();
    output.write_all(&line)?;
    output.flush()?;
    Ok(())
}

pub fn progress(done: usize, total: usize, detail: impl Into<String>) -> Result<()> {
    emit(&WorkerStdoutEvent::Progress {
        percent: 100.0 * done as f64 / total.max(1) as f64,
        detail: detail.into(),
    })
}

pub fn result(payload: impl Serialize) -> Result<()> {
    emit(&WorkerStdoutEvent::Result {
        payload: serde_json::to_value(payload)?,
    })
}
