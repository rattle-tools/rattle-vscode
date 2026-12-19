// Language-server seam. The extension talks to servers only through LanguageServerProvider, so a
// future standalone Rattle server (rattle-lsp) can be added as another provider without touching
// the commands, grammar or diagnostics code.
import * as vscode from "vscode";
import type { LanguageClient } from "vscode-languageclient/node";

export interface ServerCommand {
  command: string;
  args: string[];
}

export interface LanguageServerProvider {
  readonly id: string;
  /** Language ids this server handles. */
  readonly languages: string[];
  /** Returns undefined when the server is not configured or not installed. Speaks LSP over stdio. */
  serverCommand(config: vscode.WorkspaceConfiguration): ServerCommand | undefined;
}

/** Upstream ships `antt lsp` (diagnostics, semantic tokens, hover, go-to-definition, formatting) for
 *  AnTT files. EXPERIMENTAL: enabled only when a path is configured. The wiring is tested against a
 *  fake server; it has not been tested against a real `antt` binary. */
export const anttProvider: LanguageServerProvider = {
  id: "antt",
  languages: ["antt"],
  serverCommand(config) {
    const exe = config.get<string>("anttLanguageServer.path", "").trim();
    return exe ? { command: exe, args: ["lsp"] } : undefined;
  },
};

// A Rattle (.rt) provider is intentionally absent: upstream has no language server for Rattle.

export const providers: LanguageServerProvider[] = [anttProvider];

export class LanguageServers implements vscode.Disposable {
  private clients: LanguageClient[] = [];
  // The language client wants a log-style channel; the build output keeps its own plain channel.
  private channel = vscode.window.createOutputChannel("Rattle: language server", { log: true });

  async start(output: vscode.OutputChannel): Promise<void> {
    const config = vscode.workspace.getConfiguration("rattle");
    for (const p of providers) {
      const cmd = p.serverCommand(config);
      if (!cmd) continue;
      // Loaded only when a server is configured; most users never pay for it.
      const { LanguageClient } = await import("vscode-languageclient/node");
      const client = new LanguageClient(`rattle-${p.id}`, `Rattle: ${p.id} language server`, cmd, {
        documentSelector: p.languages.map((language) => ({ scheme: "file", language })),
        outputChannel: this.channel,
      });
      this.clients.push(client);
      client.start().catch((e: unknown) => output.appendLine(`[${p.id}] language server failed to start: ${e}`));
      output.appendLine(`[${p.id}] language server started: ${cmd.command} ${cmd.args.join(" ")}`);
    }
  }

  async restart(output: vscode.OutputChannel): Promise<void> {
    await this.stop();
    await this.start(output);
  }

  private async stop(): Promise<void> {
    const old = this.clients;
    this.clients = [];
    await Promise.all(old.map((c) => c.stop().catch(() => undefined)));
  }

  dispose(): void {
    void this.stop();
    this.channel.dispose();
  }
}
