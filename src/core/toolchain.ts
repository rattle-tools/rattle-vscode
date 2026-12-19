// Detects installed Rattle toolchains. Pure: file system and environment are injected.
import * as path from "path";

export interface Toolchain {
  /** Directory with bin/rattle and TOOLCHAIN.json (archive layout), or the legacy image root. */
  home: string;
  /** The Bazel module root: pass as --override_module=rattle=<moduleRoot>. */
  moduleRoot: string;
  compiler: string;
  layout: "archive" | "legacy-image";
  version?: string;
  upstreamCommit?: string;
  source: string;
}

export interface Probe {
  env: Record<string, string | undefined>;
  exists(p: string): boolean;
  read(p: string): string | undefined;
  realpath(p: string): string;
  /** Directories on PATH. */
  pathDirs: string[];
}

function fromHome(home: string, source: string, probe: Probe): Toolchain | undefined {
  // Archive layout: <home>/rattle/MODULE.bazel and <home>/rattle/build/rattle
  const moduleRoot = path.join(home, "rattle");
  const compiler = path.join(moduleRoot, "build", "rattle");
  if (probe.exists(path.join(moduleRoot, "MODULE.bazel")) && probe.exists(compiler)) {
    let version: string | undefined;
    let upstreamCommit: string | undefined;
    const meta = probe.read(path.join(home, "TOOLCHAIN.json"));
    if (meta) {
      try {
        const j = JSON.parse(meta);
        version = j.version;
        upstreamCommit = j.upstream_commit;
      } catch { /* unreadable metadata: still usable */ }
    }
    return { home, moduleRoot, compiler, layout: "archive", version, upstreamCommit, source };
  }
  return undefined;
}

function fromLegacy(root: string, source: string, probe: Probe): Toolchain | undefined {
  // The published 0.1.0 image: /opt/rattle/rattle is the module, compiler under build/.
  const moduleRoot = path.join(root, "rattle");
  const compiler = path.join(moduleRoot, "build", "rattle");
  if (probe.exists(path.join(moduleRoot, "MODULE.bazel")) && probe.exists(compiler)) {
    return { home: root, moduleRoot, compiler, layout: "legacy-image", source };
  }
  return undefined;
}

export function detectToolchains(configuredHome: string | undefined, probe: Probe): Toolchain[] {
  const found: Toolchain[] = [];
  const seen = new Set<string>();
  const add = (t: Toolchain | undefined) => {
    if (t && !seen.has(t.moduleRoot)) { seen.add(t.moduleRoot); found.push(t); }
  };
  const tryHome = (home: string | undefined, source: string) => {
    if (!home) return;
    add(fromHome(home, source, probe));
    add(fromLegacy(home, source, probe));
  };

  tryHome(configuredHome, "setting rattle.toolchain.home");
  tryHome(probe.env["RATTLE_HOME"], "RATTLE_HOME");
  for (const dir of probe.pathDirs) {
    const exe = path.join(dir, "rattle");
    if (!probe.exists(exe)) continue;
    let real: string;
    try { real = probe.realpath(exe); } catch { continue; }
    // real = <home>/rattle/build/rattle
    const home = path.dirname(path.dirname(path.dirname(real)));
    tryHome(home, `rattle on PATH (${dir})`);
  }
  tryHome("/opt/rattle", "/opt/rattle");
  return found;
}
