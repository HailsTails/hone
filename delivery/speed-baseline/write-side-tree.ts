import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import type { HoneCommandFailure, HoneCommandPort, HoneCommandStep } from "./hone-command-port.ts";
import type { SampleSettingsPort } from "./sample-settings-port.ts";
import type { Leftover, PreparationFailure } from "./speed-baseline-outcome.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import type { TemporaryFolderPort } from "./temporary-folder-port.ts";
import type { SideInstall } from "./write-side-install.ts";

export type SideTree = {
  readonly tree: Result<string, PreparationFailure>;
  readonly leftovers: readonly Leftover[];
};

type SideTreePorts = {
  readonly settings: SampleSettingsPort;
  readonly honeCommands: HoneCommandPort;
  readonly temporaryFolders: TemporaryFolderPort;
  readonly trees: Pick<TargetTreePort, "read">;
  readonly directories: DirectoryRemovalPort;
};

const writeSideRecords = (request: {
  readonly ports: Pick<SideTreePorts, "settings" | "honeCommands">;
  readonly install: SideInstall;
  readonly root: AbsolutePath;
  readonly baseRevision: string;
}): Result<null, PreparationFailure> => {
  const { ports, install } = request;
  const settings = ports.settings.write({ honeRoot: request.root, copy: install.directory });
  if (settings.outcome === "failed") return settings;
  const steps: readonly HoneCommandStep[] = [
    { subcommand: "project" },
    { subcommand: "record-debt", baseRevision: request.baseRevision },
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
  readonly root: AbsolutePath;
  readonly baseRevision: string;
}): SideTree => {
  const { ports, install } = request;
  const recorded = writeSideRecords(request);
  if (recorded.outcome === "failed") return { tree: recorded, leftovers: [] };
  const index = ports.temporaryFolders.write({
    place: "target-index",
    outside: install.directory,
  });
  if (index.outcome === "failed") return { tree: index, leftovers: [] };
  const tree = ports.trees.read({
    repo: install.directory,
    indexDirectory: index.value,
    excluded: [],
  });
  const removed = ports.directories.remove({ directory: index.value });
  return { tree, leftovers: removed.outcome === "failed" ? [removed.error] : [] };
};
