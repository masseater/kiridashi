# kiridashi

Follow `mstyle`, a skill in the `mstyle` plugin of [masseater/agent-plugins](github:masseater/agent-plugins) that says which skills to load in each situation. The project settings of Claude Code enable that plugin and `mstyle-principles`, and `vp install` puts the other skills in `.agents/skills/`.

Each workspace has its own AGENTS.md describing it and the rules that apply only there. Read it before changing that workspace.

This repository holds a local studio that turns a long video into lines with speakers and cuts clips from them. Its design is [issue 2814 of masseater.dev](https://github.com/masseater/masseater.dev/issues/2814).

## Tech stack

The base stack is TypeScript 7, Effect, Rust and Vite+.

## Commands

- `vp run verify` runs every check in this repository except the tests. The pre-push hook and the stop hook run it.
- `vp run ci` runs verify and every test. The `verify` workflow runs it on each push to main; tests do not run before a push.
- To run one test, run `vp test run <file>` in that package's directory.
- After a change, run `vp run -r test`, which skips the packages that the change does not reach.

## Rules

- Write no Python. Every model runs in the Rust worker.
- Send Claude only text. Pictures and sounds stay on this computer or on Colab.
- A file name in the data folder holds only ids. Names and transcripts enter a file name only when the browser downloads it.
- Build every check of the repository into msch. Do not create checks anywhere else.
- Do not write the owner's email address in this repository.
