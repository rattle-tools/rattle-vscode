import { test } from "node:test";
import * as assert from "node:assert/strict";
import { buildCommand, chooseExecution, BuildRequest } from "../../src/core/command";

const base: BuildRequest = {
  execution: "local", workspaceRoot: "/home/me/proj", target: "//...", bazelPath: "bazel",
  extraArgs: ["--keep_going"], dockerImage: "ghcr.io/rattle-tools/rattle:0.1.0", wslDistribution: "",
  platform: "linux", uid: 1000, gid: 1000,
  toolchain: { home: "/t", moduleRoot: "/t/rattle", compiler: "/t/rattle/build/rattle", layout: "archive", source: "test" },
};

test("local: overrides the rattle module and never passes --unproved", () => {
  const c = buildCommand(base);
  assert.equal(c.command, "bazel");
  assert.deepEqual(c.args, ["build", "--override_module=rattle=/t/rattle", "--keep_going", "//..."]);
  assert.ok(!c.args.some((a) => a.includes("unproved")));
});

test("local without a toolchain adds no override", () => {
  assert.deepEqual(buildCommand({ ...base, toolchain: undefined }).args, ["build", "--keep_going", "//..."]);
});

test("docker: mounts the workspace, uses the in-image module and maps paths", () => {
  const c = buildCommand({ ...base, execution: "docker" });
  assert.equal(c.command, "docker");
  assert.equal(c.containerRoot, "/workspace");
  assert.ok(c.args.includes("ghcr.io/rattle-tools/rattle:0.1.0"));
  assert.ok(c.args.includes("/home/me/proj:/workspace"));
  assert.ok(c.args.includes("1000:1000"));
  assert.match(c.args[c.args.length - 1], /--override_module=rattle=\/opt\/rattle\/rattle/);
});

test("docker on Windows passes no --user", () => {
  const c = buildCommand({ ...base, execution: "docker", platform: "win32", uid: undefined, gid: undefined });
  assert.ok(!c.args.includes("--user"));
});

test("docker quotes a target with special characters", () => {
  const c = buildCommand({ ...base, execution: "docker", target: "//a b:c" });
  assert.match(c.args[c.args.length - 1], /'\/\/a b:c'/);
});

test("wsl: runs through wsl.exe with the distribution", () => {
  const c = buildCommand({ ...base, execution: "wsl", wslDistribution: "Ubuntu-24.04", platform: "win32", workspaceRoot: "C:\\proj" });
  assert.equal(c.command, "wsl.exe");
  assert.deepEqual(c.args.slice(0, 5), ["-d", "Ubuntu-24.04", "--cd", "C:\\proj", "--"]);
});

test("auto prefers a local toolchain, then docker", () => {
  assert.equal(chooseExecution("auto", true), "local");
  assert.equal(chooseExecution("auto", false), "docker");
  assert.equal(chooseExecution("wsl", true), "wsl");
});
