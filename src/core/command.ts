// Builds the command line for a Bazel build in each execution mode. Pure.
import * as path from "path";
import { Toolchain } from "./toolchain";

export type Execution = "local" | "docker" | "wsl";

export interface BuildRequest {
  execution: Execution;
  workspaceRoot: string;
  target: string;
  bazelPath: string;
  extraArgs: string[];
  dockerImage: string;
  wslDistribution: string;
  toolchain?: Toolchain;
  platform: NodeJS.Platform;
  uid?: number;
  gid?: number;
}

export interface Command {
  command: string;
  args: string[];
  cwd: string;
  /** Path the build sees the workspace under, for mapping diagnostics back. */
  containerRoot?: string;
}

const MODULE_IN_IMAGE = "/opt/rattle/rattle";

export function bazelBuildArgs(moduleRoot: string | undefined, extra: string[], target: string): string[] {
  const args = ["build"];
  if (moduleRoot) args.push(`--override_module=rattle=${moduleRoot}`);
  return [...args, ...extra, target];
}

function shellQuote(s: string): string {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

export function buildCommand(r: BuildRequest): Command {
  switch (r.execution) {
    case "local":
      return {
        command: r.bazelPath,
        args: bazelBuildArgs(r.toolchain?.moduleRoot, r.extraArgs, r.target),
        cwd: r.workspaceRoot,
      };
    case "docker": {
      const inner = ["bazel", ...bazelBuildArgs(MODULE_IN_IMAGE, r.extraArgs, r.target)].map(shellQuote).join(" ");
      const args = ["run", "--rm", "-v", `${r.workspaceRoot}:/workspace`, "-w", "/workspace"];
      // Keep bazel-* output links and files owned by the invoking user where that is meaningful.
      if (r.platform !== "win32" && r.uid !== undefined && r.gid !== undefined) {
        args.push("--user", `${r.uid}:${r.gid}`, "-e", "HOME=/tmp/rattle-home");
      }
      args.push(r.dockerImage, "bash", "-c", inner);
      return { command: "docker", args, cwd: r.workspaceRoot, containerRoot: "/workspace" };
    }
    case "wsl": {
      const args: string[] = [];
      if (r.wslDistribution) args.push("-d", r.wslDistribution);
      // wsl.exe translates a Windows --cd path itself.
      args.push("--cd", r.workspaceRoot, "--", r.bazelPath, ...bazelBuildArgs(r.toolchain?.moduleRoot, r.extraArgs, r.target));
      return { command: "wsl.exe", args, cwd: path.dirname(r.workspaceRoot) };
    }
  }
}

/** auto: a detected local toolchain wins, then Docker. */
export function chooseExecution(setting: string, hasLocalToolchain: boolean): Execution {
  if (setting === "local" || setting === "docker" || setting === "wsl") return setting;
  if (hasLocalToolchain) return "local";
  return "docker";
}
