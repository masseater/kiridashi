# @kiridashi/executor

Runs the GPU stages. Callers use `StageExecutor` and never learn where a stage ran, except from `executedBackend` in the result.

- `StageRouter` reads the routing before every chunk, so a change in the settings takes effect from the next chunk.
- A manifest names its files with `inputReference` and `outputReference`. Only an executor replaces them with real paths, because the paths differ between this machine and Colab.
- A Colab runtime exists only inside `ColabExecutor.withSession`. Do not export `ColabSession` as a value, and do not create a runtime elsewhere.
- Runtimes carry the prefix `kiridashi-managed-`. The sweep deletes only those, and only when no running stage holds them.
- Do not raise `MAX_REMOTE_UPLOAD_BYTES`. It keeps the source movie off Colab.
- Stop a worker by interrupting its fiber. Never kill processes by name.
