# kiridashi-web

The studio that the browser shows: the videos, the cast, the lines and the player.

- A command changes the screen at once through `src/lines/apply-command.ts`, and the answer of the server confirms it. Keep both in step.
- `src/studio-door` builds the site and serves it with the studio of `kiridashi-server/testing`, and `src/testing` drives it in Chrome.
- A test waits for what the screen shows, never for a fixed time.
- `src/generated` is written by plover. Commit it.
