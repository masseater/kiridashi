use std::process::Command;

const LARGE_VRAM_GB: f64 = 20.0;
const LARGEST_VRAM_GB: f64 = 35.0;
const MIB_PER_GIB: f64 = 1024.0;

pub const USES_CUDA: bool = cfg!(feature = "cuda");

pub fn vram_gb() -> Option<f64> {
    let output = Command::new("nvidia-smi")
        .args(["--query-gpu=memory.total", "--format=csv,noheader,nounits"])
        .output()
        .ok()
        .filter(|output| output.status.success())?;
    let mib = String::from_utf8(output.stdout).ok()?;
    let mib: f64 = mib.lines().next()?.trim().parse().ok()?;
    Some(mib / MIB_PER_GIB)
}

pub fn batch_size(small: usize, large: usize) -> usize {
    if USES_CUDA && vram_gb().is_some_and(|gb| gb >= LARGE_VRAM_GB) {
        large
    } else {
        small
    }
}

pub fn has_largest_gpu() -> bool {
    vram_gb().is_some_and(|gb| gb >= LARGEST_VRAM_GB)
}
