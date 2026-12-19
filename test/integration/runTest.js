const fs = require("fs");
const os = require("os");
const path = require("path");
const { runTests } = require("@vscode/test-electron");
(async () => {
  const root = path.resolve(__dirname, "../..");
  // Each run gets a fresh copy of the fixture workspace; settings written by tests never persist.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "rattle-vscode-ws-"));
  fs.cpSync(path.join(root, "test/fixtures/workspace"), work, { recursive: true });
  try {
    await runTests({
      extensionDevelopmentPath: root,
      extensionTestsPath: path.resolve(__dirname, "suite/index.js"),
      launchArgs: [work, "--disable-extensions", "--no-sandbox", "--disable-gpu", "--disable-workspace-trust"],
    });
  } catch (e) {
    console.error("Extension-host tests failed:", e);
    process.exitCode = 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
})();
