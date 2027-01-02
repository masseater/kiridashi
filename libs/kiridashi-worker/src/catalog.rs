pub struct ModelFile {
    pub repository: &'static str,
    pub revision: &'static str,
    pub path: &'static str,
    pub saved_as: &'static str,
    pub sha256: &'static str,
}

pub struct VisionModel {
    pub weights: ModelFile,
    pub projector: ModelFile,
}

pub const SEPARATION: ModelFile = ModelFile {
    repository: "Kijai/MelBandRoFormer_comfy",
    revision: "7dc5fa7824f1f3089a5c4b130d767004ccc1ed12",
    path: "MelBandRoformer_fp32.safetensors",
    saved_as: "MelBandRoformer_fp32.safetensors",
    sha256: "bdc1643fc59480722b50b223d6b07021eacdee4cb4d72f55dd600ee3c96d6327",
};

pub const SILERO_VAD: ModelFile = ModelFile {
    repository: "onnx-community/silero-vad",
    revision: "e71cae966052b992a7eca6b17738916ce0eca4ec",
    path: "onnx/model.onnx",
    saved_as: "silero_vad_v5.onnx",
    sha256: "a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808",
};

pub const SEGMENTATION: ModelFile = ModelFile {
    repository: "onnx-community/pyannote-segmentation-3.0",
    revision: "733a93b6473d019a773298e08cefa686894b1854",
    path: "onnx/model.onnx",
    saved_as: "segmentation-3.0.onnx",
    sha256: "057ee564753071c0b09b5b611648b50ac188d50846bff5f01e9f7bbf1591ea25",
};

pub const SPEAKER_EMBEDDING: ModelFile = ModelFile {
    repository: "Wespeaker/wespeaker-voxceleb-resnet34-LM",
    revision: "f0c48c298fd835726c27956a5d617bad7115627e",
    path: "voxceleb_resnet34_LM.onnx",
    saved_as: "wespeaker-voxceleb-resnet34-LM.onnx",
    sha256: "7bb2f06e9df17cdf1ef14ee8a15ab08ed28e8d0ef5054ee135741560df2ec068",
};

pub const WHISPER_TURBO_Q8: ModelFile = ModelFile {
    repository: "ggerganov/whisper.cpp",
    revision: "5359861c739e955e79d9a303bcbc70fb988958b1",
    path: "ggml-large-v3-turbo-q8_0.bin",
    saved_as: "ggml-large-v3-turbo-q8_0.bin",
    sha256: "317eb69c11673c9de1e1f0d459b253999804ec71ac4c23c17ecf5fbe24e259a1",
};

pub const WHISPER_TURBO_F16: ModelFile = ModelFile {
    repository: "ggerganov/whisper.cpp",
    revision: "5359861c739e955e79d9a303bcbc70fb988958b1",
    path: "ggml-large-v3-turbo.bin",
    saved_as: "ggml-large-v3-turbo-f16.bin",
    sha256: "1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69",
};

pub const KOTOBA_WHISPER: ModelFile = ModelFile {
    repository: "kotoba-tech/kotoba-whisper-v2.0-ggml",
    revision: "e3a0cf6a62b95911703cfb97d819292e058f12c3",
    path: "ggml-kotoba-whisper-v2.0.bin",
    saved_as: "ggml-kotoba-whisper-v2.0.bin",
    sha256: "eff70a8a236e731abba774ba71e1f6d0fce53302137208c32207e694e0bf4546",
};

pub const QWEN_4B: VisionModel = VisionModel {
    weights: ModelFile {
        repository: "Qwen/Qwen3-VL-4B-Instruct-GGUF",
        revision: "1cd86afb9a95c410a6038ab3b40d8b578c892266",
        path: "Qwen3VL-4B-Instruct-Q4_K_M.gguf",
        saved_as: "Qwen3VL-4B-Instruct-Q4_K_M.gguf",
        sha256: "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a",
    },
    projector: ModelFile {
        repository: "Qwen/Qwen3-VL-4B-Instruct-GGUF",
        revision: "1cd86afb9a95c410a6038ab3b40d8b578c892266",
        path: "mmproj-Qwen3VL-4B-Instruct-F16.gguf",
        saved_as: "mmproj-Qwen3VL-4B-Instruct-F16.gguf",
        sha256: "256f3a43bd4205ffef48d6b92715e1e70b5b0e9aef06522584967513a9985331",
    },
};

pub const QWEN_8B: VisionModel = VisionModel {
    weights: ModelFile {
        repository: "Qwen/Qwen3-VL-8B-Instruct-GGUF",
        revision: "f982a07559d4a2f6c8744d840bf6fccab30eea96",
        path: "Qwen3VL-8B-Instruct-Q8_0.gguf",
        saved_as: "Qwen3VL-8B-Instruct-Q8_0.gguf",
        sha256: "0d264b3941185d00a74f75c4245521dae088ff1efc90ab8d1754e83f5844adb0",
    },
    projector: ModelFile {
        repository: "Qwen/Qwen3-VL-8B-Instruct-GGUF",
        revision: "f982a07559d4a2f6c8744d840bf6fccab30eea96",
        path: "mmproj-Qwen3VL-8B-Instruct-F16.gguf",
        saved_as: "mmproj-Qwen3VL-8B-Instruct-F16.gguf",
        sha256: "ca524100ebf825c9a870db1c580d03879e0da0ab2541697e2458e64891cf9d38",
    },
};

pub const QWEN_30B: VisionModel = VisionModel {
    weights: ModelFile {
        repository: "Qwen/Qwen3-VL-30B-A3B-Instruct-GGUF",
        revision: "f54435e6cc31258f04b0969105c3f6badb197931",
        path: "Qwen3VL-30B-A3B-Instruct-Q4_K_M.gguf",
        saved_as: "Qwen3VL-30B-A3B-Instruct-Q4_K_M.gguf",
        sha256: "87bb374d849f80ebdfabb304189fac9e0bd35a0f74506e6a59c51b206cbe863b",
    },
    projector: ModelFile {
        repository: "Qwen/Qwen3-VL-30B-A3B-Instruct-GGUF",
        revision: "f54435e6cc31258f04b0969105c3f6badb197931",
        path: "mmproj-Qwen3VL-30B-A3B-Instruct-F16.gguf",
        saved_as: "mmproj-Qwen3VL-30B-A3B-Instruct-F16.gguf",
        sha256: "cae72cf123cc9e08d553cd5a5055d6d3cf0f82652aa41c3e4aa424cda9a26f7f",
    },
};
