import { test } from "node:test";
import * as assert from "node:assert/strict";
import { detectCli, cliCommand, cliArgs, CliRequest } from "../../src/core/cli";
import { Probe } from "../../src/core/toolchain";

function probe(files: Record<string, string>, env: Record<string, string> = {}, pathDirs: string[] = []): Probe {
  return { env, pathDirs, exists: (p) => p in files, read: (p) => files[p], realpath: (p) => p };
}
const all = (dir: string) => Object.fromEntries(["rattle-run", "rattle-build", "rattle-check"].map((t) => [`${dir}/${t}`, ""]));

test("finds the three wrappers in the configured toolchain home and reads the variant", () => {
  const files = { ...all("/t/bin"), "/t/VARIANT": "full\n" };
  const c = detectCli("/t", probe(files));
  assert.equal(c?.check, "/t/bin/rattle-check");
  assert.equal(c?.variant, "full");
  assert.match(c!.source, /rattle\.toolchain\.home/);
});

test("finds them through RATTLE_HOME and through PATH", () => {
  assert.equal(detectCli(undefined, probe(all("/r/bin"), { RATTLE_HOME: "/r" }))?.source, "RATTLE_HOME");
  const viaPath = detectCli(undefined, probe(all("/usr/local/bin"), {}, ["/usr/bin", "/usr/local/bin"]));
  assert.equal(viaPath?.dir, "/usr/local/bin");
  assert.equal(viaPath?.variant, "unknown", "an archive install has no VARIANT file");
});

test("a partial install (one wrapper missing) is not reported", () => {
  const files = all("/t/bin"); delete files["/t/bin/rattle-run"];
  assert.equal(detectCli("/t", probe(files)), undefined);
});

test("nothing found when there are no wrappers", () => {
  assert.equal(detectCli("/nowhere", probe({}, {}, ["/usr/bin"])), undefined);
});

const base: CliRequest = {
  tool: "check", input: "src/my file.rs", proved: false, release: false, execution: "local",
  workspaceRoot: "/home/me/proj", dockerImage: "ghcr.io/rattle-tools/rattle:full", wslDistribution: "", platform: "linux", uid: 1000, gid: 1000,
  cli: { dir: "/t/bin", run: "/t/bin/rattle-run", build: "/t/bin/rattle-build", check: "/t/bin/rattle-check", variant: "full", source: "x" },
};

test("local: runs the wrapper with the path as one argument (spaces are safe)", () => {
  const c = cliCommand(base);
  assert.equal(c.command, "/t/bin/rattle-check");
  assert.deepEqual(c.args, ["src/my file.rs"]);
  assert.equal(c.cwd, "/home/me/proj");
});

test("--proved only when asked; --unproved is never added behind the user's back", () => {
  assert.deepEqual(cliArgs({ ...base, proved: true }), ["--proved", "src/my file.rs"]);
  assert.ok(!cliArgs(base).includes("--unproved"));
});

test("--release applies to run and build, not to check; program arguments follow --", () => {
  assert.ok(!cliArgs({ ...base, release: true }).includes("--release"));
  assert.deepEqual(cliArgs({ ...base, tool: "run", release: true, programArgs: ["a", "b c"] }), ["--release", "src/my file.rs", "--", "a", "b c"]);
});

test("docker: mounts the workspace at /src, runs as the user, maps paths back", () => {
  const c = cliCommand({ ...base, execution: "docker", proved: true });
  assert.equal(c.command, "docker");
  assert.equal(c.containerRoot, "/src");
  assert.deepEqual(c.args.slice(0, 5), ["run", "--rm", "-v", "/home/me/proj:/src", "-w"]);
  assert.ok(c.args.includes("1000:1000"));
  assert.deepEqual(c.args.slice(-3), ["rattle-check", "--proved", "src/my file.rs"]);
});

test("docker on Windows passes no --user; wsl uses wsl.exe and the distribution", () => {
  assert.ok(!cliCommand({ ...base, execution: "docker", platform: "win32", uid: undefined, gid: undefined }).args.includes("--user"));
  const w = cliCommand({ ...base, execution: "wsl", wslDistribution: "Ubuntu-24.04", platform: "win32", workspaceRoot: "C:\\proj" });
  assert.equal(w.command, "wsl.exe");
  assert.deepEqual(w.args.slice(0, 5), ["-d", "Ubuntu-24.04", "--cd", "C:\\proj", "--"]);
});

test("without detected wrappers the bare name is used", () => {
  assert.equal(cliCommand({ ...base, cli: undefined }).command, "rattle-check");
});
