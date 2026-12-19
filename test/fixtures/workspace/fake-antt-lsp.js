#!/usr/bin/env node
// Minimal LSP server over stdio, standing in for `antt lsp` in extension-host tests.
// On didOpen it publishes one diagnostic, so a test can see the whole client wiring work.
let buf = Buffer.alloc(0);
const send = (m) => { const b = Buffer.from(JSON.stringify(m)); process.stdout.write(`Content-Length: ${b.length}\r\n\r\n`); process.stdout.write(b); };
process.stdin.on("data", (d) => {
  buf = Buffer.concat([buf, d]);
  for (;;) {
    const i = buf.indexOf("\r\n\r\n");
    if (i < 0) return;
    const m = /Content-Length: (\d+)/i.exec(buf.slice(0, i).toString());
    const len = Number(m[1]);
    if (buf.length < i + 4 + len) return;
    const msg = JSON.parse(buf.slice(i + 4, i + 4 + len).toString());
    buf = buf.slice(i + 4 + len);
    handle(msg);
  }
});
function handle(m) {
  if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: { capabilities: { textDocumentSync: 1 } } });
  else if (m.method === "shutdown") send({ jsonrpc: "2.0", id: m.id, result: null });
  else if (m.method === "exit") process.exit(0);
  else if (m.method === "textDocument/didOpen") {
    send({ jsonrpc: "2.0", method: "textDocument/publishDiagnostics", params: { uri: m.params.textDocument.uri, diagnostics: [
      { range: { start: { line: 0, character: 0 }, end: { line: 0, character: 6 } }, severity: 2, source: "fake-antt", message: "fake antt diagnostic" } ] } });
  }
}
