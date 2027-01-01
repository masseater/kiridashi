pub struct ModelFile {
    pub repository: &'static str,
    pub revision: &'static str,
    pub path: &'static str,
    pub saved_as: &'static str,
    pub sha256: &'static str,
}

pub struct ModelSet {
    pub repository: &'static str,
    pub revision: &'static str,
    pub directory: &'static str,
    pub quantized: &'static [&'static str],
    pub files: &'static [(&'static str, &'static str)],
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

pub const QWEN_4B: ModelSet = ModelSet {
    repository: "mistralrs-community/Qwen3-VL-4B-Instruct-UQFF",
    revision: "5c32c405f18f3fd37b9718cee7749e2ed8e7016d",
    directory: "qwen3-vl-4b-uqff",
    quantized: &["q4k-0.uqff"],
    files: &[
        (
            "edac7703329133edfc53e46ac0081835144c99d7eebf28b71c732694d435224d",
            "config.json",
        ),
        (
            "8469742d1fce0de951c8909b26a2c0c0d8490837ce476efb114da9e0cefc4d44",
            "generation_config.json",
        ),
        (
            "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516",
            "preprocessor_config.json",
        ),
        (
            "d2a930c579c34bdfe117203763ef5544448bf3b149b5af7726079662c1e3cbd1",
            "tokenizer.json",
        ),
        (
            "c2da771801886ad9ae98181793ffd3dfb7f1af30f6f7c6a4e15d7dbba52e2399",
            "tokenizer_config.json",
        ),
        (
            "26167648f44edf9570c1a0052d4892b52b804442324efd15d725242aa74db012",
            "residual.safetensors",
        ),
        (
            "50f2c497d8e6e2acb133a5d4027b98218b3b47b96dd466713cb16c85e5e8748d",
            "q4k-0.uqff",
        ),
    ],
};

pub const QWEN_8B: ModelSet = ModelSet {
    repository: "Qwen/Qwen3-VL-8B-Instruct",
    revision: "0c351dd01ed87e9c1b53cbc748cba10e6187ff3b",
    directory: "qwen3-vl-8b",
    quantized: &[],
    files: &[
        (
            "5c72a170d2a4a1a3bc5adad2e689ae28138a9700e5b8c96c0266331e86c0acce",
            "chat_template.json",
        ),
        (
            "5cd452860dc1e9c29dd71cc3cef7f39b338b7a40793f7a260655c2d3568f3661",
            "config.json",
        ),
        (
            "8469742d1fce0de951c8909b26a2c0c0d8490837ce476efb114da9e0cefc4d44",
            "generation_config.json",
        ),
        (
            "520b2e05079402e9468a8701d03d1154d14b2599593afb6effa7fb60c1bff070",
            "model.safetensors.index.json",
        ),
        (
            "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516",
            "preprocessor_config.json",
        ),
        (
            "a5d85b6dcc535e6b93115a9ef287e6132fdbf30270da6218194ba742261173c7",
            "tokenizer.json",
        ),
        (
            "c2da771801886ad9ae98181793ffd3dfb7f1af30f6f7c6a4e15d7dbba52e2399",
            "tokenizer_config.json",
        ),
        (
            "7768af27c1fafa9cc9011c1dc20067e03f8915e03b63504550e11d5066986d13",
            "video_preprocessor_config.json",
        ),
        (
            "d5d0aef0eb170fc7453a296c43c0849a56f510555d3588e4fd662bb35490aefa",
            "model-00001-of-00004.safetensors",
        ),
        (
            "8be88fb5501e4d5719a6d4cc212e6a13480330e74f3e8c77daa1a68f199106b5",
            "model-00002-of-00004.safetensors",
        ),
        (
            "83de00eafe6e0d57ccd009dbcf71c9974d74df2f016c27afb7e95aafd16b2192",
            "model-00003-of-00004.safetensors",
        ),
        (
            "0a88b98e9f96270973f567e6a2c103ede6ccdf915ca3075e21c755604d0377a5",
            "model-00004-of-00004.safetensors",
        ),
    ],
};

pub const QWEN_30B: ModelSet = ModelSet {
    repository: "mistralrs-community/Qwen3-VL-30B-A3B-Instruct-UQFF",
    revision: "74950c90b7a963a600fce157743f0fcba9de86a1",
    directory: "qwen3-vl-30b-a3b-uqff",
    quantized: &["q4k-0.uqff", "q4k-1.uqff"],
    files: &[
        (
            "6129b3f54d517a18553cf7525ff4886be6831c5806fc094d632b8ef38d859912",
            "config.json",
        ),
        (
            "1e241830b48b397cb0900101421df5450baddc7adf01e5fc86b5615865f3bae4",
            "generation_config.json",
        ),
        (
            "27225450ac9c6529872ee1924fcb0962ff5634834f817040f444118116f4e516",
            "preprocessor_config.json",
        ),
        (
            "d2a930c579c34bdfe117203763ef5544448bf3b149b5af7726079662c1e3cbd1",
            "tokenizer.json",
        ),
        (
            "c2da771801886ad9ae98181793ffd3dfb7f1af30f6f7c6a4e15d7dbba52e2399",
            "tokenizer_config.json",
        ),
        (
            "6462729a7953f8ba7f7ec35492740723c68288ea0a5bdfd99256ba4c1fcabdde",
            "residual.safetensors",
        ),
        (
            "3b80d6a8c3fb88c330753303cafaf04df63fc2bf94efc80654ecba49e84bca53",
            "q4k-0.uqff",
        ),
        (
            "7ea1c77bf8963e64ac5297a05c0ec867d9546dd3edf2b444299f65a1d0f26c02",
            "q4k-1.uqff",
        ),
    ],
};
