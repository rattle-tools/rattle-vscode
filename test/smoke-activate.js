// Loads the BUNDLED extension (dist/extension.js) against a permissive stub of the `vscode` module
// and calls activate()/deactivate(). Catches missing modules and import-time crashes that unit
// tests cannot. It is not a substitute for running inside a real VS Code (see docs/testing.md).
const Module = require("module");
const orig = Module._load;
const calls = [];
const noop = () => ({ dispose() {}, show() {}, hide() {}, clear() {}, append() {}, appendLine() {} });
const vscode = {
  window: { createOutputChannel: noop, createStatusBarItem: noop },
  languages: { createDiagnosticCollection: noop },
  StatusBarAlignment: { Left: 1 }, ProgressLocation: { Notification: 15 }, DiagnosticSeverity: { Error: 0, Warning: 1 },
  workspace: { getConfiguration: () => ({ get: (_k, d) => d }), onDidChangeConfiguration: () => ({ dispose() {} }), workspaceFolders: undefined, isTrusted: true },
  commands: { registerCommand: (id) => { calls.push(id); return { dispose() {} }; } },
};
Module._load = function (request, ...rest) { return request === "vscode" ? vscode : orig.call(this, request, ...rest); };

const ext = require("../dist/extension.js");
const subs = [];
ext.activate({ subscriptions: subs });
const expected = ["rattle.build", "rattle.verify", "rattle.buildCurrentPackage", "rattle.checkFile", "rattle.verifyFile", "rattle.runFile", "rattle.detectToolchain", "rattle.showOutput", "rattle.clearDiagnostics"];
const missing = expected.filter((c) => !calls.includes(c));
if (missing.length) { console.error("FAIL missing commands:", missing); process.exit(1); }
ext.deactivate();
console.log(`PASS bundle activates; registered ${calls.length} commands`);
