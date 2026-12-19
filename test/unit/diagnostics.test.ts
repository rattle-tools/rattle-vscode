import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { parseOutput } from "../../src/core/diagnostics";

const fixture = (n: string) => fs.readFileSync(path.join(__dirname, "../../../test/fixtures", n), "utf8");

test("parses the rattle proof error with position and goal detail", () => {
  const d = parseOutput(fixture("rejected-build.txt"), { workspaceRoot: "/ws" });
  const r = d.find((x) => x.source === "rattle");
  assert.ok(r, "rattle diagnostic present");
  assert.equal(r.severity, "error");
  assert.equal(r.file, "/ws/rejected/src/lib.rt");
  assert.equal(r.line, 4);   // line 5, 0-based
  assert.equal(r.column, 0);
  assert.match(r.message, /`add` has goals that its tactic doesn't prove/);
  assert.match(r.message, /goal overflow_add-result/);
  assert.doesNotMatch(r.message, /pub fn add/, "source excerpt is not repeated");
});

test("parses the bazel ERROR line", () => {
  const d = parseOutput(fixture("rejected-build.txt"), { workspaceRoot: "/ws" });
  const b = d.find((x) => x.source === "bazel");
  assert.ok(b);
  assert.equal(b.file, "/home/dev/project/rejected/BUILD.bazel");
  assert.equal(b.line, 2);
  assert.equal(b.column, 14);
});

test("maps container paths back to the workspace", () => {
  const text = "ERROR: /workspace/x/BUILD.bazel:1:1: boom\nerror: bad\n --> /workspace/x/src/lib.rt:2:3\n";
  const d = parseOutput(text, { workspaceRoot: "/home/me/proj", containerRoot: "/workspace" });
  assert.deepEqual(d.map((x) => x.file), ["/home/me/proj/x/BUILD.bazel", "/home/me/proj/x/src/lib.rt"]);
});

test("a successful build yields no diagnostics", () => {
  assert.equal(parseOutput(fixture("ok-build.txt"), { workspaceRoot: "/ws" }).length, 0);
});

test("a header without a location line is ignored", () => {
  assert.equal(parseOutput("error: something\nno location here\n", { workspaceRoot: "/ws" }).length, 0);
});

test("warnings keep their severity", () => {
  const d = parseOutput("warning: careful\n --> a.rt:1:1\n", { workspaceRoot: "/ws" });
  assert.equal(d[0].severity, "warning");
});
