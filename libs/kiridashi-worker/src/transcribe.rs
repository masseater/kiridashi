use std::path::Path;

use anyhow::{Result, anyhow};
use whisper_rs::{
    DtwMode, DtwModelPreset, DtwParameters, FullParams, SamplingStrategy, WhisperContext,
    WhisperContextParameters, WhisperState, install_logging_hooks,
};

use kiridashi_worker::protocol::{
    DetectVadResult, SpeechIsland, TranscribeAsrResult, TranscribeManifest, TranscribedSegment,
    WhisperVariant,
};

use crate::{
    audio::{SPEECH_RATE, read_speech, speech_ms_at},
    catalog::{self, ModelFile},
    device::USES_CUDA,
    flac::FlacReader,
    models,
    progress::{self, progress},
    turns::SpeakerActivity,
    vad,
    words::{Piece, is_mark, join_pieces, split_lines},
};

const DTW_MEMORY: usize = 256 * 1024 * 1024;
const KOTOBA_DECODER_LAYERS: i32 = 2;
const BEAM_SIZE: i32 = 5;
const THREADS: i32 = 4;
const MS_PER_TICK: i64 = 10;
const PAD_MS: u64 = 100;
const LONGEST_TAIL_MS: u64 = 400;
const MIN_INPUT: usize = SPEECH_RATE + SPEECH_RATE / 10;

const fn model_of(variant: WhisperVariant) -> (ModelFile, DtwMode<'static>) {
    let turbo = DtwMode::ModelPreset {
        model_preset: DtwModelPreset::LargeV3Turbo,
    };
    match variant {
        WhisperVariant::LargeV3TurboQ80 => (catalog::WHISPER_TURBO_Q8, turbo),
        WhisperVariant::LargeV3TurboF16 => (catalog::WHISPER_TURBO_F16, turbo),
        WhisperVariant::KotobaV22 => (
            catalog::KOTOBA_WHISPER,
            DtwMode::TopMost {
                n_top: KOTOBA_DECODER_LAYERS,
            },
        ),
    }
}

struct Transcriber {
    context: WhisperContext,
    state: WhisperState,
    activity: SpeakerActivity,
}

impl Transcriber {
    fn load(variant: WhisperVariant) -> Result<Self> {
        install_logging_hooks();
        let (model, mode) = model_of(variant);
        let mut parameters = WhisperContextParameters::default();
        parameters.use_gpu(USES_CUDA);
        parameters.dtw_parameters(DtwParameters {
            mode,
            dtw_mem_size: DTW_MEMORY,
        });
        let context = WhisperContext::new_with_params(models::resolve(&model)?, parameters)?;
        let state = context.create_state()?;
        Ok(Self {
            context,
            state,
            activity: SpeakerActivity::new()?,
        })
    }

    fn pieces(&self, offset_ms: u64, length_ms: u64) -> Result<Vec<Piece>> {
        let end_of_text = self.context.token_eot();
        let at = |ticks: i64| {
            let ms = u64::try_from(ticks.max(0) * MS_PER_TICK).unwrap_or_default();
            offset_ms + ms.min(length_ms)
        };
        let mut pieces: Vec<Piece> = Vec::new();
        for segment in self.state.as_iter() {
            for index in 0..segment.n_tokens() {
                let token = segment
                    .get_token(index)
                    .ok_or_else(|| anyhow!("whisper lost a token"))?;
                let data = token.token_data();
                if data.id >= end_of_text {
                    continue;
                }
                let onset = if data.t_dtw >= 0 { data.t_dtw } else { data.t0 };
                let start_ms = at(onset).max(pieces.last().map_or(0, |piece| piece.start_ms));
                if let Some(previous) = pieces.last_mut() {
                    previous.end_ms = previous.end_ms.min(start_ms).max(previous.start_ms);
                }
                let bytes = token.to_bytes()?.to_vec();
                let tail_ms = if str::from_utf8(&bytes).is_ok_and(is_mark) {
                    0
                } else {
                    LONGEST_TAIL_MS
                };
                pieces.push(Piece {
                    bytes,
                    start_ms,
                    end_ms: (start_ms + tail_ms).min(offset_ms + length_ms),
                    probability: f64::from(data.p),
                });
            }
        }
        Ok(pieces)
    }

    fn transcribe(
        &mut self,
        reader: &mut FlacReader,
        island: &SpeechIsland,
        language: &str,
    ) -> Result<Vec<TranscribedSegment>> {
        let start_ms = island.start_ms.saturating_sub(PAD_MS);
        let end_ms = island.end_ms + PAD_MS;
        let mut speech = read_speech(reader, start_ms, end_ms)?;
        let changes: Vec<u64> = self
            .activity
            .changes(&speech)?
            .into_iter()
            .map(|sample| start_ms + speech_ms_at(sample))
            .collect();
        speech.resize(speech.len().max(MIN_INPUT), 0.0);

        let mut parameters = FullParams::new(SamplingStrategy::BeamSearch {
            beam_size: BEAM_SIZE,
            patience: -1.0,
        });
        parameters.set_language(Some(language));
        parameters.set_token_timestamps(true);
        parameters.set_no_context(true);
        parameters.set_suppress_nst(true);
        parameters.set_n_threads(THREADS);
        parameters.set_print_progress(false);
        parameters.set_print_realtime(false);
        parameters.set_print_special(false);
        parameters.set_print_timestamps(false);
        self.state.full(parameters, &speech)?;

        let pieces = self.pieces(start_ms, end_ms - start_ms)?;
        Ok(split_lines(join_pieces(&pieces), &changes))
    }
}

pub fn run(manifest: &TranscribeManifest) -> Result<()> {
    match manifest {
        TranscribeManifest::DetectVad {
            vocals_flac_path,
            speech_threshold,
            min_silence_split_ms,
            scene_silence_boundary_ms,
        } => progress::result(DetectVadResult {
            islands: vad::detect(
                Path::new(vocals_flac_path),
                *speech_threshold as f32,
                *min_silence_split_ms,
                *scene_silence_boundary_ms,
            )?,
        }),
        TranscribeManifest::AsrIslands {
            vocals_flac_path,
            model_variant,
            language,
            islands,
        } => {
            progress(0, islands.len(), "load")?;
            let mut transcriber = Transcriber::load(*model_variant)?;
            let mut reader = FlacReader::open(Path::new(vocals_flac_path))?;
            let language = language.as_deref().unwrap_or("auto");
            let mut segments = Vec::new();
            for (index, island) in islands.iter().enumerate() {
                segments.extend(transcriber.transcribe(&mut reader, island, language)?);
                progress(
                    index + 1,
                    islands.len(),
                    format!("island {}", island.island_index),
                )?;
            }
            progress::result(TranscribeAsrResult { segments })
        }
    }
}
