# kiridashi-server

Serves the studio on 127.0.0.1, keeps the ledger in SQLite and runs the pipeline.

- `vp run studio:debug` starts a second studio on port 4320 with the debug worker and its own data.
- A stage writes its files to the staging area, and its commit moves them and marks the chunk `DONE` in one transaction. Anything less breaks resuming.
- `recovery.ts` runs before the pipeline starts: it returns `RUNNING` chunks to `PENDING`, empties the staging area and deletes orphaned Colab runtimes.
- A renamed character or a reassigned line changes only the ledger, never a file.
- `src/testing` is a whole studio with an imagined movie, worker, Colab and Claude. The browser tests of `kiridashi-web` use it through `kiridashi-server/testing`, and its `index.ts` exports nothing else.
- The server tests live in `src/testing`, because they drive the studio from outside and a test in a module would make an import cycle.
