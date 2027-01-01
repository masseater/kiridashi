import { CAST } from "./decide-cast.ts";
import { JOBS } from "./decide-jobs.ts";
import { LINES } from "./decide-lines.ts";
import { PLAYER } from "./decide-player.ts";
import { StudioMessage } from "./studio-message.ts";
import type { Message } from "./studio-message.ts";
import type { Decision, Studio } from "./studio-state.ts";

/** @hime5 kiridashi-web.studio.deciders */
const DECIDERS = { ...JOBS, ...CAST, ...LINES, ...PLAYER } as const;

/** @stability experimental */
export const decide = (message: Message, studio: Studio): Decision =>
  StudioMessage.match(message, DECIDERS)(studio);
