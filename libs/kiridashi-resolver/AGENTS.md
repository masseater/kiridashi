# @kiridashi/resolver

Names the speaker of every line and corrects the transcripts of a video with Claude, from text alone.

- Claude gets no built-in tool and no setting of the machine. `resolverOptions` fixes the options; do not loosen them.
- Nothing in an answer or a prompt may hold an image, a sound or a file path. Questions about the picture go to the local visual model through `ask_local_vlm`.
- `ResolverLedger` is the only way to the database. The server implements it.
- `resolveCast` runs once per video and names the MAIN clusters. `resolveScene` runs per scene and fails while a line of the scene has no speaker.
