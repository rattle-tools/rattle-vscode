# Rattle for VS Code (unofficial)

Community extension for the [Rattle](https://github.com/anthropics/rattle) language and its proof
language AnTT. It is **not affiliated with, endorsed by, or supported by Anthropic**. Rattle is an
upstream research preview that is "not security audited"; do not use it, or this extension, on
untrusted code. This extension is an early version, not production ready.

## Features

| Feature | Status |
|---|---|
| Recognise `.rt` (Rattle) and `.antt` (AnTT) files | tested in a real VS Code host |
| Syntax highlighting: Rattle grammar (keywords from upstream's lexer), AnTT grammar (upstream's), AnTT inside `requires`/`ensures`/`always`/`total_if`/`panics_only_if` clauses | grammar unit-tested |
| Language configuration (comments, brackets, auto-closing) and snippets | present, not tested beyond JSON validity |
| Detect installed toolchains (setting, `RATTLE_HOME`, `PATH`, `/opt/rattle`) | unit-tested |
| `Rattle: Build`, `Verify Proofs`, `Build Package of Current File` through Bazel | exercised with a fake `bazel` in a real host; not yet against a real build inside the extension |
| Compiler and Bazel errors in the Problems panel | tested in a real host with captured real compiler output |
| Check / Verify / Run the current file with the `rattle-check` / `rattle-run` wrappers (toolchain 0.2.0 and later) | wrapper detection and command lines unit-tested; errors in the Problems panel tested in a real VS Code with fake wrappers; not yet against a real image |
| Local, Docker and WSL execution | command construction unit-tested; Docker and WSL runs not yet exercised |
| `antt lsp` for `.antt` files (experimental, off by default) | client wiring tested in a real VS Code against a fake server; untested with a real `antt` binary |

**What it does not have:** a language server for Rattle. Upstream has none; see
[docs/architecture.md](docs/architecture.md). There is no completion, go-to-definition or hover for
`.rt` files, and no formatter integration yet.

"Verify" is a Bazel build of the target. A Rattle build succeeds only if every proof obligation is
discharged. The extension never passes `--unproved`.

## Requirements

Visual Studio Code 1.91 or newer, and a Rattle toolchain: the [community archive or image](https://github.com/rattle-tools/rattle-toolchain)
(Linux x86-64 with AVX2), Bazel 9.3.1 (Bazelisk works), and either a local toolchain or Docker.
On Windows, use WSL (open the folder with the Remote - WSL extension, or set `rattle.execution` to `wsl`).

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `rattle.execution` | `auto` | `auto` (local toolchain, else Docker), `local`, `docker`, `wsl` |
| `rattle.toolchain.home` | empty | Toolchain directory; otherwise auto-detected |
| `rattle.bazel.path` | `bazel` | Bazel or Bazelisk |
| `rattle.bazel.extraArgs` | `["--keep_going"]` | Extra `bazel build` arguments |
| `rattle.build.target` | `//...` | Target pattern |
| `rattle.docker.image` | `ghcr.io/rattle-tools/rattle:0.1.0` | Image for Docker mode |
| `rattle.wsl.distribution` | empty | Distribution for WSL mode |
| `rattle.anttLanguageServer.path` | empty | Experimental: path to an `antt` binary |

Local builds pass `--override_module=rattle=<toolchain>/rattle`, so your `MODULE.bazel` only needs
`bazel_dep(name = "rattle")`.

## Install

Releases attach a `.vsix`; install it with `code --install-extension rattle-vscode-<version>.vsix`.
Marketplace publication is prepared but not done (see [CONTRIBUTING.md](CONTRIBUTING.md)).

## Security

Build and verify commands run Bazel and the Rattle compiler on your workspace and are **disabled in
untrusted workspaces**. See [SECURITY.md](SECURITY.md).

## License

Apache-2.0. `syntaxes/antt.tmLanguage.json` is upstream's, copyright Anthropic PBC, Apache-2.0
(see [NOTICE](NOTICE)).
