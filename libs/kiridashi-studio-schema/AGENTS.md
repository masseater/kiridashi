# @kiridashi/studio-schema

Holds every Schema that the studio, the worker and Claude exchange, and the pure calculations on them.

- It depends on `effect` alone. Do not import files, a database, HTTP or the DOM here.
- `src/index.ts` exports Schemas and constants. A calculation is a member of `VoiceClustering`, `VlmSelection`, `PaddingClamp` or `ExportFilename`, because msch lets a package export data or functions, not both.
- `worker-ipc-schema.ts` is the source of the Rust types. After a change, run `vp run kiridashi-worker#codegen`.
- A centroid is always computed again from the lines of the character. Do not update it in place, or a corrected line keeps its influence.
