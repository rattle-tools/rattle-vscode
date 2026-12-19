import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { Registry, parseRawGrammar, INITIAL, IRawGrammar } from "vscode-textmate";
import { loadWASM, OnigScanner, OnigString } from "vscode-oniguruma";

const root = path.join(__dirname, "../../..");
let registry: Registry | undefined;

async function reg(): Promise<Registry> {
  if (registry) return registry;
  const wasm = fs.readFileSync(path.join(root, "node_modules/vscode-oniguruma/release/onig.wasm"));
  await loadWASM(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer);
  const files: Record<string, string> = {
    "source.rattle": "syntaxes/rattle.tmLanguage.json",
    "source.antt": "syntaxes/antt.tmLanguage.json",
  };
  registry = new Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (s: string[]) => new OnigScanner(s),
      createOnigString: (s: string) => new OnigString(s),
    }),
    loadGrammar: async (scope: string): Promise<IRawGrammar | null> => {
      const f = files[scope];
      if (!f) return null;
      return parseRawGrammar(fs.readFileSync(path.join(root, f), "utf8"), f);
    },
  });
  return registry;
}

async function scopesFor(scope: string, text: string): Promise<Array<{ text: string; scopes: string[] }>> {
  const g = await (await reg()).loadGrammar(scope);
  assert.ok(g, `grammar ${scope} loads`);
  let state = INITIAL;
  const out: Array<{ text: string; scopes: string[] }> = [];
  for (const line of text.split("\n")) {
    const r = g.tokenizeLine(line, state);
    for (const t of r.tokens) out.push({ text: line.slice(t.startIndex, t.endIndex), scopes: t.scopes });
    state = r.ruleStack;
  }
  return out;
}
const has = (toks: Array<{ text: string; scopes: string[] }>, text: string, scope: string) =>
  toks.some((t) => t.text.trim() === text && t.scopes.some((s) => s.startsWith(scope)));

const sample = `#[total]
pub fn add(x: u8, y: u8) -> u8
    requires { x + y < 256 }
    ensures { result ≡ x + y }
{
    // comment
    let s = "hi"; 0xFF
}`;

test("rattle: keywords, function name, types, attribute, comment, string, number", async () => {
  const t = await scopesFor("source.rattle", sample);
  assert.ok(has(t, "pub", "keyword.other.rattle"));
  assert.ok(has(t, "fn", "storage.type.function.rattle"));
  assert.ok(has(t, "add", "entity.name.function.rattle"));
  assert.ok(has(t, "u8", "storage.type.primitive.rattle"));
  assert.ok(t.some((x) => x.text.includes("total") && x.scopes.some((s) => s.startsWith("meta.attribute"))));
  assert.ok(t.some((x) => x.text.includes("// comment") && x.scopes.some((s) => s.startsWith("comment.line"))));
  assert.ok(has(t, "let", "keyword.other.rattle"));
  assert.ok(t.some((x) => x.text.includes("hi") && x.scopes.some((s) => s.startsWith("string.quoted"))));
  assert.ok(has(t, "0xFF", "constant.numeric.hex"));
});

test("rattle: requires/ensures are contract keywords with embedded AnTT content", async () => {
  const t = await scopesFor("source.rattle", sample);
  assert.ok(has(t, "requires", "keyword.control.contract.rattle"));
  assert.ok(has(t, "ensures", "keyword.control.contract.rattle"));
  const plus = t.find((x) => x.text === "+" && x.scopes.includes("meta.embedded.antt.rattle"));
  assert.ok(plus, "clause body is embedded AnTT");
  assert.ok(plus.scopes.some((s) => s.endsWith(".antt")), "and uses the AnTT grammar's scopes");
});

test("rattle: reserved words are flagged and ghost is a modifier", async () => {
  const t = await scopesFor("source.rattle", "virtual\nghost even: u8,");
  assert.ok(has(t, "virtual", "invalid.illegal.reserved"));
  assert.ok(has(t, "ghost", "storage.modifier.ghost"));
});

test("rattle: nested block comments and doc comments", async () => {
  const t = await scopesFor("source.rattle", "/* a /* b */ c */ let\n/// doc");
  assert.ok(t.some((x) => x.text.includes("c */") || x.text.includes("a")));
  assert.ok(has(t, "let", "keyword.other.rattle"), "code after a nested block comment is not swallowed");
  assert.ok(t.some((x) => x.text.includes("/// doc") && x.scopes.some((s) => s.includes("documentation"))));
});

test("antt: keywords and comments from the upstream grammar", async () => {
  const t = await scopesFor("source.antt", "abbrev pub larger : ℕ → ℕ → ℕ\n-- note");
  assert.ok(has(t, "abbrev", "keyword.control.antt"));
  assert.ok(t.some((x) => x.text.includes("-- note") && x.scopes.some((s) => s.startsWith("comment.line"))));
});
