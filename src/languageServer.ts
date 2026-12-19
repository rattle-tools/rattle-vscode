// Language-server seam. The extension talks to servers only through LanguageServerProvider, so a
// future standalone Rattle server (rattle-lsp) can be added as another provider without touching
// the commands, grammar or diagnostics code.
import * as vscode from "vscode";
import type { LanguageClient, ServerOptions } from "vscode-languageclient/node";

export interface LanguageServerProvider {
  readonly id: string;
  /** Language ids this server handles. */
  readonly languages: string[];
  /** Returns undefined when the server is not configured or not installed. */
  serverOptions(config: vscode.WorkspaceConfiguration): ServerOptions | undefined;
}

/** Upstream ships `antt lsp` (diagnostics, semantic tokens, hover, go-to-definition, formatting) for
 *  AnTT files. EXPERIMENTAL: enabled only when a path is configured; not tested against a real binary. */
export const anttProvider: LanguageServerProvider = {
  id: "antt",
  languages: ["antt"],
  serverOptions(config) {
    const exe = config.get<string>("anttLanguageServer.path", "").trim();
    if (!exe) return undefined;
    // transport 0 is TransportKind.stdio; spelled out so this module needs no runtime import.
    return { command: exe, args: ["lsp"], transport: 0 } as ServerOptions;
  },
};

// A Rattle (.rt) provider is intentionally absent: upstream has no language server for Rattle.

export const providers: LanguageServerProvider[] = [anttProvider];

export class LanguageServers implements vscode.Disposable {
  private clients: LanguageClient[] = [];

  async start(output: vscode.OutputChannel): Promise<void> {
    const config = vscode.workspace.getConfiguration("rattle");
    for (const p of providers) {
      const serverOptions = p.serverOptions(config);
      if (!serverOptions) continue;
      // Loaded only when a server is configured; most users never pay for it.
      const { LanguageClient } = await import("vscode-languageclient/node");
      const clientOptions = {
        documentSelector: p.languages.map((language) => ({ scheme: "file", language })),
        outputChannel: output,
      };
      const client = new LanguageClient(`rattle-${p.id}`, `Rattle: ${p.id} language server`, serverOptions, clientOptions);
      client.start().catch((e) => output.appendLine(`[${p.id}] language server failed to start: ${e}`));
      this.clients.push(client);
    }
  }

  dispose(): void {
    for (const c of this.clients) void c.stop();
    this.clients = [];
  }
}
