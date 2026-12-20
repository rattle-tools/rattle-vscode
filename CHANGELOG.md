# Changelog

## 0.2.0 - 2026-12-19
- Detects the `rattle-run`, `rattle-build` and `rattle-check` wrappers of toolchain 0.2.0 (configured toolchain home, `RATTLE_HOME`, `PATH`).
- New commands: Check Current File, Verify Current File (Proofs), Run Current File. Compiler errors appear in the Problems panel.
  They never add `--unproved` on their own; `rattle.cli.proved` makes Check and Run verify proofs.
- Settings: `rattle.cli.proved`, `rattle.cli.release`, `rattle.cli.dockerImage`.
- The Bazel Build and Verify commands are unchanged.

## 0.1.0 - unreleased
- Initial version: Rattle and AnTT language support, snippets, toolchain detection, Bazel build and
  verify commands, Problems-panel diagnostics, local/Docker/WSL command modes, optional `antt lsp`.
