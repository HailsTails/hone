import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { HoneCommandFailure, HoneCommandPort, HoneCommandStep } from "./hone-command-port.ts";
import { readTargetTree, type TargetTree, type TargetTreeReadPorts } from "./read-target-tree.ts";
import type { SampleSettingsPort } from "./sample-settings-port.ts";
import type { PreparationFailure } from "./speed-baseline-outcome.ts";
import type { SideInstall } from "./write-side-install.ts";

export type SideSample = {
  readonly baseRevision: string;
  readonly settings: RepoPath;
};

type SideTreePorts = TargetTreeReadPorts & {
  readonly settings: Pick<SampleSettingsPort, "write">;
  readonly honeCommands: HoneCommandPort;
};

const writeSideRecords = (request: {
  readonly ports: Pick<SideTreePorts, "settings" | "honeCommands">;
  readonly install: SideInstall;
  readonly settingsRoot: AbsolutePath;
  readonly sample: SideSample;
}): Result<null, PreparationFailure> => {
  const { ports, install } = request;
  const settings = ports.settings.write({
    honeRoot: request.settingsRoot,
    copy: install.directory,
    settings: request.sample.settings,
  });
  if (settings.outcome === "failed") return settings;
  const steps: readonly HoneCommandStep[] = [
    { subcommand: "project" },
    { subcommand: "record-debt", baseRevision: request.sample.baseRevision },
    { subcommand: "project" },
    { subcommand: "prune-debt", baseRevision: request.sample.baseRevision },
    { subcommand: "project" },
  ];
  return steps.reduce<Result<null, HoneCommandFailure>>(
    (previous, step) =>
      previous.outcome === "failed"
        ? previous
        : ports.honeCommands.run({ command: install.command, repo: install.directory, step }),
    { outcome: "ok", value: null },
  );
};

export const writeSideTree = (request: {
  readonly ports: SideTreePorts;
  readonly install: SideInstall;
  readonly settingsRoot: AbsolutePath;
  readonly sample: SideSample;
}): TargetTree => {
  const recorded = writeSideRecords(request);
  return recorded.outcome === "failed"
    ? { tree: recorded, leftovers: [] }
    : readTargetTree({ ports: request.ports, repo: request.install.directory, excluded: [] });
};
