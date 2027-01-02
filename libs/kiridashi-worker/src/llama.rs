use std::{
    env,
    ffi::OsString,
    fs,
    io::{BufRead, BufReader, Cursor},
    iter,
    net::{Ipv4Addr, TcpListener},
    path::{Path, PathBuf},
    process::{Child, ChildStderr, Command, Stdio},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};

use anyhow::{Context, Result, anyhow, bail};
use base64::{Engine, prelude::BASE64_STANDARD};
use image::{ImageFormat, ImageReader};
use serde::Deserialize;
use serde_json::{Value, json};
use ureq::Agent;

use crate::{catalog::VisionModel, device::USES_CUDA, models};

const FOLDER: &str = "llama";
const PROGRAM: &str = "llama-server";
const CONTEXT_TOKENS: &str = "8192";
const START_CHECK: Duration = Duration::from_millis(200);
const LIBRARY_PATH: &str = if cfg!(windows) {
    "PATH"
} else {
    "LD_LIBRARY_PATH"
};

pub struct Llama {
    child: Child,
    agent: Agent,
    address: String,
    ran_out_of_memory: Arc<AtomicBool>,
}

pub struct Question<'a> {
    pub media: Vec<Value>,
    pub prompt: &'a str,
    pub schema: Option<&'a Value>,
    pub max_tokens: usize,
}

#[derive(Deserialize)]
struct Completion {
    choices: Vec<Choice>,
}

#[derive(Deserialize)]
struct Choice {
    message: Message,
}

#[derive(Deserialize)]
struct Message {
    content: String,
}

pub fn picture_part(path: &Path) -> Result<Value> {
    let picture = ImageReader::open(path)?.with_guessed_format()?.decode()?;
    let mut png = Cursor::new(Vec::new());
    picture.to_rgb8().write_to(&mut png, ImageFormat::Png)?;
    let data = BASE64_STANDARD.encode(png.into_inner());
    Ok(json!({
        "type": "image_url",
        "image_url": { "url": format!("data:image/png;base64,{data}") },
    }))
}

pub fn video_part(video: &[u8]) -> Value {
    json!({
        "type": "input_video",
        "input_video": { "data": BASE64_STANDARD.encode(video) },
    })
}

fn body_of(question: &Question<'_>) -> Value {
    let mut content = question.media.clone();
    content.push(json!({ "type": "text", "text": question.prompt }));
    let mut body = json!({
        "messages": [{ "role": "user", "content": content }],
        "temperature": 0,
        "max_tokens": question.max_tokens,
        "cache_prompt": false,
    });
    if let Some(schema) = question.schema {
        body["response_format"] = json!({
            "type": "json_schema",
            "json_schema": { "name": "answer", "strict": true, "schema": schema },
        });
    }
    body
}

fn is_out_of_memory(line: &str) -> bool {
    let line = line.to_ascii_lowercase();
    line.contains("out of memory") || line.contains("failed to allocate")
}

fn relay(stderr: ChildStderr, ran_out_of_memory: &AtomicBool) {
    for line in BufReader::new(stderr).lines().map_while(Result::ok) {
        if is_out_of_memory(&line) {
            ran_out_of_memory.store(true, Ordering::Relaxed);
        }
        eprintln!("{line}");
    }
}

fn program() -> Result<(PathBuf, PathBuf)> {
    let worker = env::current_exe()?;
    let directory = worker
        .parent()
        .ok_or_else(|| anyhow!("the worker is in no folder"))?
        .to_owned();
    let shipped = directory
        .join(FOLDER)
        .join(format!("{PROGRAM}{}", env::consts::EXE_SUFFIX));
    let program = if fs::exists(&shipped)? {
        shipped
    } else {
        PathBuf::from(PROGRAM)
    };
    Ok((program, directory))
}

fn libraries(directory: PathBuf) -> Result<OsString> {
    let known = env::var_os(LIBRARY_PATH).unwrap_or_default();
    let places = iter::once(directory)
        .chain(env::split_paths(&known).filter(|place| !place.as_os_str().is_empty()));
    Ok(env::join_paths(places)?)
}

fn free_port() -> Result<u16> {
    Ok(TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?
        .local_addr()?
        .port())
}

impl Llama {
    pub fn start(model: &VisionModel) -> Result<Self> {
        let weights = models::resolve(&model.weights)?;
        let projector = models::resolve(&model.projector)?;
        let (program, directory) = program()?;
        let port = free_port()?;
        let mut command = Command::new(&program);
        command
            .arg("--model")
            .arg(weights)
            .arg("--mmproj")
            .arg(projector)
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .args(["--ctx-size", CONTEXT_TOKENS, "--parallel", "1"])
            .args(["--cache-ram", "0", "--no-ui", "--offline"])
            .env(LIBRARY_PATH, libraries(directory)?)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        if !USES_CUDA {
            command.args(["--device", "none", "--no-mmproj-offload"]);
        }
        let mut child = command
            .spawn()
            .with_context(|| format!("cannot start {}", program.display()))?;
        let ran_out_of_memory = Arc::new(AtomicBool::new(false));
        if let Some(stderr) = child.stderr.take() {
            let seen = Arc::clone(&ran_out_of_memory);
            thread::spawn(move || relay(stderr, &seen));
        }
        let agent = Agent::config_builder()
            .proxy(None)
            .http_status_as_error(false)
            .build()
            .into();
        let mut server = Self {
            child,
            agent,
            address: format!("http://127.0.0.1:{port}"),
            ran_out_of_memory,
        };
        server.wait_until_ready()?;
        Ok(server)
    }

    fn wait_until_ready(&mut self) -> Result<()> {
        let health = format!("{}/health", self.address);
        loop {
            if let Some(status) = self.child.try_wait()? {
                bail!(self.failure(&format!("{PROGRAM} ended with {status}")));
            }
            if let Ok(response) = self.agent.get(&health).call()
                && response.status().is_success()
            {
                return Ok(());
            }
            thread::sleep(START_CHECK);
        }
    }

    fn failure(&self, message: &str) -> String {
        if self.ran_out_of_memory.load(Ordering::Relaxed) {
            format!("{message}: out of memory")
        } else {
            message.to_owned()
        }
    }

    pub fn answer(&self, question: &Question<'_>) -> Result<String> {
        let mut response = self
            .agent
            .post(format!("{}/v1/chat/completions", self.address))
            .header("content-type", "application/json")
            .send(body_of(question).to_string())
            .with_context(|| self.failure(&format!("{PROGRAM} did not answer")))?;
        let status = response.status();
        let text = response.body_mut().read_to_string()?;
        if !status.is_success() {
            bail!(self.failure(&format!("{PROGRAM} answered {status}: {text}")));
        }
        let completion: Completion = serde_json::from_str(&text)?;
        completion
            .choices
            .into_iter()
            .next()
            .map(|choice| choice.message.content)
            .ok_or_else(|| anyhow!("the vision model gave no answer"))
    }
}

impl Drop for Llama {
    fn drop(&mut self) {
        if let Err(error) = self.child.kill().and_then(|()| self.child.wait()) {
            eprintln!("cannot stop {PROGRAM}: {error}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{Question, body_of, is_out_of_memory};
    use serde_json::json;

    #[test]
    fn puts_the_schema_and_the_media_before_the_prompt() {
        let schema = json!({ "type": "object" });
        let body = body_of(&Question {
            media: vec![json!({ "type": "input_video" })],
            prompt: "誰?",
            schema: Some(&schema),
            max_tokens: 5,
        });
        assert_eq!(
            body["messages"][0]["content"],
            json!([{ "type": "input_video" }, { "type": "text", "text": "誰?" }])
        );
        assert_eq!(body["response_format"]["json_schema"]["schema"], schema);
    }

    #[test]
    fn notices_a_full_gpu_in_the_log() {
        assert!(is_out_of_memory("CUDA error: out of memory"));
        assert!(!is_out_of_memory("model loaded"));
    }
}
