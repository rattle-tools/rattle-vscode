// Runs inside VS Code's extension host. Plain assert, no framework.
const assert = require("assert");
const path = require("path");
const vscode = require("vscode");

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const activate = async () => {
  const ext = vscode.extensions.getExtension("rattle-tools.rattle-vscode");
  assert.ok(ext, "extension is loaded in the host");
  await ext.activate();
};
const ws = () => vscode.workspace.workspaceFolders[0].uri.fsPath;

test("language ids are recognised from file extensions", async () => {
  const rt = await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(ws(), "rejected/src/lib.rt")));
  assert.strictEqual(rt.languageId, "rattle");
  const antt = await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(ws(), "sample.antt")));
  assert.strictEqual(antt.languageId, "antt");
});

test("commands are registered", async () => {
  await activate();
  const all = await vscode.commands.getCommands(true);
  for (const c of ["rattle.build", "rattle.verify", "rattle.checkFile", "rattle.verifyFile", "rattle.runFile", "rattle.buildCurrentPackage", "rattle.detectToolchain", "rattle.showOutput", "rattle.clearDiagnostics"]) {
    assert.ok(all.includes(c), `missing ${c}`);
  }
});

test("configuration defaults", async () => {
  const c = vscode.workspace.getConfiguration("rattle");
  assert.strictEqual(c.get("execution"), "auto", `execution=${c.get("execution")}`);
  assert.strictEqual(c.get("build.target"), "//...", `build.target=${c.get("build.target")}`);
  assert.deepStrictEqual(c.get("bazel.extraArgs"), ["--keep_going"]);
});

test("detectToolchain runs without throwing", async () => {
  await vscode.commands.executeCommand("rattle.detectToolchain");
});

test("Verify puts the compiler's proof error into the Problems panel", async () => {
  const c = vscode.workspace.getConfiguration("rattle");
  await c.update("execution", "local", vscode.ConfigurationTarget.Workspace);
  await c.update("bazel.path", path.join(ws(), "fake-bazel.sh"), vscode.ConfigurationTarget.Workspace);
  const uri = vscode.Uri.file(path.join(ws(), "rejected/src/lib.rt"));
  await vscode.commands.executeCommand("rattle.verify");
  let diags = [];
  for (let i = 0; i < 50 && diags.length === 0; i++) { await sleep(200); diags = vscode.languages.getDiagnostics(uri); }
  assert.ok(diags.length >= 1, "diagnostic published for rejected/src/lib.rt");
  const d = diags[0];
  assert.strictEqual(d.severity, vscode.DiagnosticSeverity.Error);
  assert.strictEqual(d.range.start.line, 4);
  assert.match(d.message, /goal overflow_add-result/);
  assert.strictEqual(d.source, "rattle");
  await vscode.commands.executeCommand("rattle.clearDiagnostics");
  assert.strictEqual(vscode.languages.getDiagnostics(uri).length, 0);
});

test("antt language server wiring: a configured server's diagnostics reach the Problems panel", async () => {
  await activate();
  const c = vscode.workspace.getConfiguration("rattle");
  const uri = vscode.Uri.file(path.join(ws(), "sample.antt"));
  try {
    await c.update("anttLanguageServer.path", path.join(ws(), "fake-antt-lsp.js"), vscode.ConfigurationTarget.Workspace);
    await vscode.workspace.openTextDocument(uri);
    let diags = [];
    for (let i = 0; i < 100 && diags.length === 0; i++) { await sleep(200); diags = vscode.languages.getDiagnostics(uri); }
    assert.ok(diags.length >= 1, "diagnostic from the fake language server");
    assert.strictEqual(diags[0].message, "fake antt diagnostic");
  } finally {
    await c.update("anttLanguageServer.path", undefined, vscode.ConfigurationTarget.Workspace);
  }
});

test("check and verify use the rattle-check wrapper and show its errors in the Problems panel", async () => {
  await activate();
  const c = vscode.workspace.getConfiguration("rattle");
  const file = path.join(ws(), "rejected/src/lib.rt");
  const uri = vscode.Uri.file(file);
  try {
    await c.update("execution", "local", vscode.ConfigurationTarget.Workspace);
    await c.update("toolchain.home", path.join(ws(), "fake-home"), vscode.ConfigurationTarget.Workspace);
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    const messageAfter = async (command) => {
      await vscode.commands.executeCommand("rattle.clearDiagnostics");
      await vscode.commands.executeCommand(command);
      let diags = [];
      for (let i = 0; i < 50 && diags.length === 0; i++) { await sleep(200); diags = vscode.languages.getDiagnostics(uri); }
      assert.ok(diags.length >= 1, `diagnostic published after ${command}`);
      return diags[0].message;
    };
    const check = await messageAfter("rattle.checkFile");
    assert.strictEqual(check, "args: rejected/src/lib.rt", "check passes only the path (no silent --unproved, no --proved)");
    const verify = await messageAfter("rattle.verifyFile");
    assert.strictEqual(verify, "args: --proved rejected/src/lib.rt", "verify adds --proved");
  } finally {
    await c.update("execution", undefined, vscode.ConfigurationTarget.Workspace);
    await c.update("toolchain.home", undefined, vscode.ConfigurationTarget.Workspace);
  }
});

exports.run = async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log(`PASS ${name}`); }
    catch (e) { failed++; console.log(`FAIL ${name}\n  ${e && e.message}`); }
  }
  if (failed) throw new Error(`${failed} extension-host test(s) failed`);
};
