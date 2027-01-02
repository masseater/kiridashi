import { Schema } from "effect";

/** @hime5 kiridashi.routing.gpu-stage-name */
export const GpuStageName = Schema.Literals(["separate", "transcribe", "embed", "vlm"]);

/** @hime5 kiridashi.routing.stage */
export const STAGE = {
  probe: "PROBE",
  separate: "SEPARATE",
  transcribe: "TRANSCRIBE",
  embed: "EMBED",
  vlm: "VLM",
  resolveCast: "RESOLVE_CAST",
  resolveScene: "RESOLVE_SCENE",
  slice: "SLICE",
} as const;

export const StageName = Schema.Literals([
  STAGE.probe,
  STAGE.separate,
  STAGE.transcribe,
  STAGE.embed,
  STAGE.vlm,
  STAGE.resolveCast,
  STAGE.resolveScene,
  STAGE.slice,
]);

/** @hime5 kiridashi.routing.backend */
export const BACKEND = { local: "local", colab: "colab", claude: "claude" } as const;

export const BackendKind = Schema.Literals([BACKEND.local, BACKEND.colab]);

export const ExecutedBackend = Schema.Literals([BACKEND.local, BACKEND.colab, BACKEND.claude]);

/** @hime5 kiridashi.routing.colab-gpu-tier */
export const ColabGpuTier = Schema.Literals(["A100", "L4", "T4"]);

/** @hime5 kiridashi.routing.stage-routing-config */
export const StageRoutingConfig = Schema.Struct({
  separate: BackendKind,
  transcribe: BackendKind,
  embed: BackendKind,
  vlm: BackendKind,
});

/** @hime5 kiridashi.routing.default-stage-routing */
export const DEFAULT_STAGE_ROUTING = {
  separate: BACKEND.local,
  transcribe: BACKEND.local,
  embed: BACKEND.local,
  vlm: BACKEND.local,
} as const satisfies typeof StageRoutingConfig.Type;

/** @hime5 kiridashi.routing.app-routing */
export const AppRouting = Schema.Struct({
  routing: StageRoutingConfig,
  colabGpuPreference: ColabGpuTier,
  autoFallbackToLocal: Schema.Boolean,
});

/** @hime5 kiridashi.routing.colab-auth */
export const COLAB_AUTH = {
  notConfigured: "NOT_CONFIGURED",
  signedOut: "SIGNED_OUT",
  connected: "CONNECTED",
} as const;

export const ColabAuthStatus = Schema.Literals([
  COLAB_AUTH.notConfigured,
  COLAB_AUTH.signedOut,
  COLAB_AUTH.connected,
]);
