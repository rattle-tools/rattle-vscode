// Detects the rattle-run / rattle-build / rattle-check wrappers (toolchain 0.2.0 and later) and builds their command lines.
// Pure: file system and environment are injected.
import * as path from "path";
import { Probe } from "./toolchain";
import { Command, Execution } from "./command";

export interface CliTools {
  dir: string;
  run: string;
  build: string;
  check: string;
  /** slim, full, dev or unknown (an archive install has no VARIANT file). */
  variant: string;
  source: string;
}

const TOOLS = ["rattle-run", "rattle-build", "rattle-check"];

function inDir(dir: string, source: string, probe: Probe): CliTools | undefined {
  const [run, build, check] = TOOLS.map((t) => path.join(dir, t));
  if (!(probe.exists(run) && probe.exists(build) && probe.exists(check))) return undefined;
  const variant = (probe.read(path.join(dir, "..", "VARIANT")) ?? "unknown").trim() || "unknown";
  return { dir, run, build, check, variant, source };
}

/** Looks in the configured toolchain home, RATTLE_HOME, then PATH. All three wrappers must be present. */
export function detectCli(configuredHome: string | undefined, probe: Probe): CliTools | undefined {
  const candidates: Array<[string | undefined, string]> = [
    [configuredHome ? path.join(configuredHome, "bin") : undefined, "setting rattle.toolchain.home"],
    [probe.env["RATTLE_HOME"] ? path.join(probe.env["RATTLE_HOME"] as string, "bin") : undefined, "RATTLE_HOME"],
    ...probe.pathDirs.map((d): [string, string] => [d, `PATH (${d})`]),
  ];
  for (const [dir, source] of candidates) {
    if (!dir) continue;
    const found = inDir(dir, source, probe);
    if (found) return found;
  }
  return undefined;
}

export type CliTool = "run" | "build" | "check";

export interface CliRequest {
  tool: CliTool;
  /** Path of the file or folder, relative to the workspace root (as the user would type it). */
  input: string;
  proved: boolean;
  release: boolean;
  execution: Execution;
  workspaceRoot: string;
  dockerImage: string;
  wslDistribution: string;
  cli?: CliTools;
  platform: NodeJS.Platform;
  uid?: number;
  gid?: number;
  programArgs?: string[];
}

/** The wrapper's own arguments: never --unproved explicitly, so the image's default mode (proved in full) is not silently overridden. */
export function cliArgs(r: Pick<CliRequest, "tool" | "input" | "proved" | "release" | "programArgs">): string[] {
  const args: string[] = [];
  if (r.proved) args.push("--proved");
  if (r.release && r.tool !== "check") args.push("--release");
  args.push(r.input);
  if (r.tool === "run" && r.programArgs && r.programArgs.length > 0) args.push("--", ...r.programArgs);
  return args;
}

export function cliCommand(r: CliRequest): Command {
  const name = `rattle-${r.tool}`;
  const args = cliArgs(r);
  switch (r.execution) {
    case "local": {
      const exe = r.cli ? r.cli[r.tool] : name;
      return { command: exe, args, cwd: r.workspaceRoot };
    }
    case "docker": {
      const d = ["run", "--rm", "-v", `${r.workspaceRoot}:/src`, "-w", "/src"];
      if (r.platform !== "win32" && r.uid !== undefined && r.gid !== undefined) {
        d.push("--user", `${r.uid}:${r.gid}`, "-e", "HOME=/tmp/rattle-home");
      }
      d.push(r.dockerImage, name, ...args);
      return { command: "docker", args: d, cwd: r.workspaceRoot, containerRoot: "/src" };
    }
    case "wsl": {
      const w: string[] = [];
      if (r.wslDistribution) w.push("-d", r.wslDistribution);
      w.push("--cd", r.workspaceRoot, "--", name, ...args);
      return { command: "wsl.exe", args: w, cwd: path.dirname(r.workspaceRoot) };
    }
  }
}
