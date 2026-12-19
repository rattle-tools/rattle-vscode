# Testing

| Command | What it covers |
|---|---|
| `npm run lint` | TypeScript type check |
| `npm test` | 24 unit tests: output parser (real captured output), toolchain detection, command lines, TextMate grammars (via vscode-textmate) |
| `npm run test:smoke` | the bundled `dist/extension.js` activates against a stub `vscode` module |
| `npm run test:integration` | seven tests in a real VS Code (needs a display; use `xvfb-run` on Linux): language ids, commands, defaults, toolchain detection, Verify -> Problems panel using a fake `bazel` that prints captured real compiler output, and the language-client wiring using a fake `antt lsp` server |

Not covered: a real Bazel build driven from the extension, Docker and WSL execution, a real `antt lsp` binary,
Windows and macOS hosts, the Remote - WSL scenario.
