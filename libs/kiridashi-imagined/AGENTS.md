# @kiridashi/imagined

What the tests of the other packages stand on.

- `colab` answers as the Colab REST API and as the Jupyter server of a runtime, through `msw`.
- `screen` opens the studio in a frame, and reads and presses it as a person does.
- It imports no package that uses it in tests, or the workspaces would depend on each other in a circle.
