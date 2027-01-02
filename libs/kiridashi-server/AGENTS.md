# @kiridashi/server

Serves the studio on 127.0.0.1, keeps the ledger in SQLite and runs the pipeline.

- A stage writes its files to the staging area, and its commit moves them and marks the chunk `DONE` in one transaction. Anything less breaks resuming.
- `recovery.ts` runs before the pipeline starts: it returns `RUNNING` chunks to `PENDING`, empties the staging area and deletes orphaned Colab runtimes.
- A renamed character or a reassigned line changes only the ledger, never a file.
- `src/imagined-studio` is a whole studio with an imagined movie, worker, Colab and Claude. The browser tests of `kiridashi-web` use it through `@kiridashi/server/imagined-studio`.
- The server tests live there too, because they drive the studio from outside and a test in a module would make an import cycle.
