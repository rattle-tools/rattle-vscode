import { test } from "node:test";
import * as assert from "node:assert/strict";
import { detectToolchains, Probe } from "../../src/core/toolchain";

function fakeProbe(files: Record<string, string>, links: Record<string, string> = {}, env: Record<string, string> = {}, pathDirs: string[] = []): Probe {
  return {
    env, pathDirs,
    exists: (p) => p in files || p in links,
    read: (p) => files[p],
    realpath: (p) => links[p] ?? p,
  };
}
const archive = {
  "/t/rattle-0.1.0/rattle/MODULE.bazel": "",
  "/t/rattle-0.1.0/rattle/build/rattle": "",
  "/t/rattle-0.1.0/TOOLCHAIN.json": JSON.stringify({ version: "0.1.0", upstream_commit: "3237c14" }),
};

test("finds an archive toolchain from the setting and reads its metadata", () => {
  const r = detectToolchains("/t/rattle-0.1.0", fakeProbe(archive));
  assert.equal(r.length, 1);
  assert.equal(r[0].layout, "archive");
  assert.equal(r[0].version, "0.1.0");
  assert.equal(r[0].moduleRoot, "/t/rattle-0.1.0/rattle");
});

test("finds it from RATTLE_HOME", () => {
  const r = detectToolchains(undefined, fakeProbe(archive, {}, { RATTLE_HOME: "/t/rattle-0.1.0" }));
  assert.equal(r[0].source, "RATTLE_HOME");
});

test("finds it through a symlink on PATH", () => {
  const links = { "/t/rattle-0.1.0/bin/rattle": "/t/rattle-0.1.0/rattle/build/rattle" };
  const r = detectToolchains(undefined, fakeProbe(archive, links, {}, ["/t/rattle-0.1.0/bin"]));
  assert.equal(r[0].home, "/t/rattle-0.1.0");
});

test("recognises the legacy 0.1.0 image layout under /opt/rattle", () => {
  const files = { "/opt/rattle/rattle/MODULE.bazel": "", "/opt/rattle/rattle/build/rattle": "" };
  const r = detectToolchains(undefined, fakeProbe(files));
  assert.equal(r[0].layout, "archive"); // same on-disk shape: <home>/rattle/{MODULE.bazel,build/rattle}
  assert.equal(r[0].moduleRoot, "/opt/rattle/rattle");
});

test("returns nothing when no toolchain exists", () => {
  assert.deepEqual(detectToolchains("/nowhere", fakeProbe({})), []);
});

test("does not list the same toolchain twice", () => {
  const r = detectToolchains("/t/rattle-0.1.0", fakeProbe(archive, {}, { RATTLE_HOME: "/t/rattle-0.1.0" }));
  assert.equal(r.length, 1);
});
