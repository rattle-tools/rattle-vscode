import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import { spawn } from "child_process";
import { detectToolchains, Toolchain, Probe } from "./core/toolchain";
import { buildCommand, chooseExecution } from "./core/command";
import { parseOutput } from "./core/diagnostics";
import { LanguageServers } from "./languageServer";

let output: vscode.OutputChannel;
let diagnostics: vscode.DiagnosticCollection;
let status: vscode.StatusBarItem;
let running: ReturnType<typeof spawn> | undefined;
let toolchain: Toolchain | undefined;

function probe(): Probe {
  return {
    env: process.env,
    exists: (p) => fs.existsSync(p),
    read: (p) => { try { return fs.readFileSync(p, "utf8"); } catch { return undefined; } },
    realpath: (p) => fs.realpathSync(p),
    pathDirs: (process.env.PATH ?? "").split(path.delimiter).filter(Boolean),
  };
}

function refreshToolchain(): Toolchain | undefined {
  const cfg = vscode.workspace.getConfiguration("rattle");
  const found = detectToolchains(cfg.get<string>("toolchain.home"), probe());
  toolchain = found[0];
  status.text = toolchain
    ? `$(check) Rattle ${toolchain.version ?? "(" + toolchain.layout + ")"}`
    : "$(warning) Rattle: no local toolchain";
  status.tooltip = toolchain
    ? `${toolchain.moduleRoot}\nfound via ${toolchain.source}`
    : "No local Rattle toolchain found. Docker or WSL execution can still be used.";
  status.show();
  return toolchain;
}

async function runBuild(kind: "build" | "verify", target?: string): Promise<void> {
  if (!vscode.workspace.isTrusted) {
    void vscode.window.showWarningMessage(
      "Rattle build and verify are disabled in untrusted workspaces: upstream says Rattle must not be used on untrusted code.");
    return;
  }
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) { void vscode.window.showErrorMessage("Open a folder with a Bazel workspace first."); return; }
  if (running) { void vscode.window.showWarningMessage("A Rattle build is already running."); return; }

  const cfg = vscode.workspace.getConfiguration("rattle");
  const tc = refreshToolchain();
  const execution = chooseExecution(cfg.get<string>("execution", "auto"), tc !== undefined);
  const cmd = buildCommand({
    execution,
    workspaceRoot: folder.uri.fsPath,
    target: target ?? cfg.get<string>("build.target", "//..."),
    bazelPath: cfg.get<string>("bazel.path", "bazel"),
    extraArgs: cfg.get<string[]>("bazel.extraArgs", ["--keep_going"]),
    dockerImage: cfg.get<string>("docker.image", "ghcr.io/rattle-tools/rattle:0.1.0"),
    wslDistribution: cfg.get<string>("wsl.distribution", ""),
    toolchain: tc,
    platform: process.platform,
    uid: process.getuid?.(),
    gid: process.getgid?.(),
  });

  diagnostics.clear();
  output.clear();
  output.show(true);
  output.appendLine(`[${kind}] ${execution}: ${cmd.command} ${cmd.args.join(" ")}`);
  if (kind === "verify") {
    output.appendLine("[verify] A Rattle build succeeds only if every proof obligation is discharged; proofs are never skipped.");
  }

  let captured = "";
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: `Rattle: ${kind} ${cmd.args[cmd.args.length - 1]}`, cancellable: true },
    (_progress, token) => new Promise<void>((resolve) => {
      running = spawn(cmd.command, cmd.args, { cwd: cmd.cwd });
      token.onCancellationRequested(() => running?.kill());
      const sink = (d: Buffer) => { const t = d.toString(); captured += t; output.append(t); };
      running.stdout?.on("data", sink);
      running.stderr?.on("data", sink);
      running.on("error", (e) => { output.appendLine(`[error] could not start ${cmd.command}: ${e.message}`); });
      running.on("close", (code) => {
        running = undefined;
        publish(captured, folder.uri.fsPath, cmd.containerRoot);
        output.appendLine(`\n[${kind}] exited with code ${code}`);
        if (code === 0) void vscode.window.showInformationMessage(`Rattle ${kind} succeeded.`);
        else void vscode.window.showErrorMessage(`Rattle ${kind} failed (exit ${code}). See the Problems panel and output.`);
        resolve();
      });
    }),
  );
}

function publish(text: string, workspaceRoot: string, containerRoot?: string): void {
  const byFile = new Map<string, vscode.Diagnostic[]>();
  for (const d of parseOutput(text, { workspaceRoot, containerRoot })) {
    if (!fs.existsSync(d.file)) continue; // e.g. external repositories inside Bazel's cache
    const range = new vscode.Range(d.line, d.column, d.line, Number.MAX_SAFE_INTEGER);
    const diag = new vscode.Diagnostic(range, d.message,
      d.severity === "error" ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning);
    diag.source = d.source === "rattle" ? "rattle" : "bazel";
    const list = byFile.get(d.file) ?? [];
    list.push(diag);
    byFile.set(d.file, list);
  }
  for (const [file, list] of byFile) diagnostics.set(vscode.Uri.file(file), list);
}

function packageOfActiveFile(): string | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  const file = vscode.window.activeTextEditor?.document.uri.fsPath;
  if (!folder || !file) return undefined;
  let dir = path.dirname(file);
  while (dir.startsWith(folder.uri.fsPath)) {
    if (fs.existsSync(path.join(dir, "BUILD.bazel")) || fs.existsSync(path.join(dir, "BUILD"))) {
      const rel = path.relative(folder.uri.fsPath, dir).split(path.sep).join("/");
      return `//${rel}:all`;
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return undefined;
}

export function activate(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel("Rattle");
  diagnostics = vscode.languages.createDiagnosticCollection("rattle");
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  status.command = "rattle.detectToolchain";
  const servers = new LanguageServers();
  context.subscriptions.push(output, diagnostics, status, servers);

  context.subscriptions.push(
    vscode.commands.registerCommand("rattle.build", () => runBuild("build")),
    vscode.commands.registerCommand("rattle.verify", () => runBuild("verify")),
    vscode.commands.registerCommand("rattle.buildCurrentPackage", () => {
      const t = packageOfActiveFile();
      if (!t) { void vscode.window.showWarningMessage("No Bazel package (BUILD.bazel) found above the active file."); return; }
      return runBuild("build", t);
    }),
    vscode.commands.registerCommand("rattle.detectToolchain", () => {
      const tc = refreshToolchain();
      output.show(true);
      output.appendLine(tc
        ? `Toolchain: ${tc.moduleRoot} (${tc.layout}${tc.version ? ", " + tc.version : ""}${tc.upstreamCommit ? ", upstream " + tc.upstreamCommit.slice(0, 7) : ""}) via ${tc.source}`
        : "No local Rattle toolchain found. Set rattle.toolchain.home, install the archive, or use rattle.execution = docker.");
    }),
    vscode.commands.registerCommand("rattle.showOutput", () => output.show(true)),
    vscode.commands.registerCommand("rattle.clearDiagnostics", () => diagnostics.clear()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("rattle")) refreshToolchain();
      if (e.affectsConfiguration("rattle.anttLanguageServer")) {
        void servers.restart(output).catch((err) => output.appendLine(`[language server] ${err}`));
      }
    }),
  );

  refreshToolchain();
  void servers.start(output).catch((e) => output.appendLine(`[language server] ${e}`));
}

export function deactivate(): void {
  running?.kill();
}
