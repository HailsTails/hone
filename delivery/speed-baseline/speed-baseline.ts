import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultGitExecutionPort } from "../../src/infrastructure/git/git-port.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import {
  createDefaultDirectoryPort,
  createDefaultFileTextPort,
} from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createTemporaryDirectoryOutside } from "../../src/infrastructure/node/file-system/temporary-directory-port.ts";
import { createDefaultPackageManifestPort } from "../../src/infrastructure/node/modules/package-manifest-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { BUN_POLICY, createBunTargetInstallPort } from "./bun-adapter.ts";
import { createClockPort } from "./clock-adapter.ts";
import { createCommandLineArgumentsPort } from "./command-line-adapter.ts";
import { countOxlintLaunches } from "./count-oxlint-launches.ts";
import { createDirectoryRemovalPort } from "./directory-removal-adapter.ts";
import {
  createBaselineCheckoutPort,
  createTargetCopyPort,
  createTargetTreePort,
} from "./git-adapter.ts";
import { createInstalledCommandPort } from "./installed-command-adapter.ts";
import { createLockfilesPort } from "./lockfiles-adapter.ts";
import {
  createHoneCheckPort,
  createHoneCommandPort,
  createLaunchCountExecutionPort,
  createOxlintLaunchPort,
  createSampleExecutionPort,
} from "./node-adapter.ts";
import {
  createHoneDependenciesPort,
  createHonePackagePort,
  createPnpmTargetInstallPort,
  PNPM_POLICY,
} from "./pnpm-adapter.ts";
import { createEnvironmentVariablePort, defaultRunningProcessSurface } from "./process-adapter.ts";
import { readTargetTree } from "./read-target-tree.ts";
import { removeTargetCopy } from "./remove-sample.ts";
import { runSpeedBaseline } from "./run-speed-baseline.ts";
import { runSpeedPairs } from "./run-speed-pairs.ts";
import { runSpeedSample, type SampleStages } from "./run-speed-sample.ts";
import { runTimedChecks } from "./run-timed-checks.ts";
import { createSampleSettingsPort } from "./sample-settings-adapter.ts";
import { removeSpeedSides } from "./speed-baseline-cleanup.ts";
import type { SpeedBaselinePorts } from "./speed-baseline-ports.ts";
import { createTemporaryFolderPort } from "./temporary-folder-adapter.ts";
import { writeSample } from "./write-sample.ts";
import { writeSideInstall } from "./write-side-install.ts";
import { writeSideInstalls } from "./write-side-installs.ts";
import { writeSideTree } from "./write-side-tree.ts";
import { writeSideTrees } from "./write-side-trees.ts";
import { writeSpeedBaselineReport } from "./write-speed-baseline-report.ts";
import { type CleanUpPhase, writeSpeedSides } from "./write-speed-sides.ts";
import { writeTarballs } from "./write-tarballs.ts";

const PAIR_COUNT = 5;

const host = createDefaultProcessPort({});
const path = createDefaultPathPort({});
const git = createDefaultGitExecutionPort({});
const pnpm = {
  node: createDefaultExecutionPort({ policy: PNPM_POLICY }),
  environment: createEnvironmentVariablePort({ processSurface: defaultRunningProcessSurface }),
};
const directories = createDefaultDirectoryPort({});
const fileText = createDefaultFileTextPort({});
const honeRoot = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "..", ".."] }),
);

const ports: SpeedBaselinePorts = {
  arguments: createCommandLineArgumentsPort({ arguments: host.arguments, path }),
  checkouts: createBaselineCheckoutPort({ git, path, repository: honeRoot }),
  dependencies: createHoneDependenciesPort(pnpm),
  packages: createHonePackagePort({ ...pnpm, path }),
  copies: createTargetCopyPort({ git, path }),
  trees: createTargetTreePort({ git, path, createGit: createDefaultGitExecutionPort }),
  lockfiles: createLockfilesPort({ directories }),
  installers: {
    bun: createBunTargetInstallPort({ bun: createDefaultExecutionPort({ policy: BUN_POLICY }) }),
    pnpm: createPnpmTargetInstallPort(pnpm),
  },
  installedCommands: createInstalledCommandPort({ path, fileText }),
  temporaryFolders: createTemporaryFolderPort({
    path,
    directories,
    allocateOutside: createTemporaryDirectoryOutside,
  }),
  directories: createDirectoryRemovalPort({ tree: createDefaultDirectoryTreePort({}) }),
  resolutions: createDefaultPackageManifestPort({ path }),
  checks: createHoneCheckPort({
    createExecution: createSampleExecutionPort,
    cpuTimeReportUrl: new URL("./cpu-time-report.ts", import.meta.url).href,
  }),
  clock: createClockPort(),
};

const sideTreePorts = {
  ...ports,
  settings: createSampleSettingsPort({ fileText, path }),
  honeCommands: createHoneCommandPort({
    node: createDefaultExecutionPort({ policy: PNPM_POLICY }),
  }),
};

const sampleStages: SampleStages = {
  writeSample: (request) => writeSample({ ...request, ports }),
  runTimedChecks: (request) => runTimedChecks({ ...request, ports }),
  removeSample: (request) => removeTargetCopy({ ...request, ports }),
};

const oxlintLaunches = createOxlintLaunchPort({
  createExecution: (request) =>
    createLaunchCountExecutionPort({
      ...request,
      launchReportUrl: new URL("./oxlint-launch-report.ts", import.meta.url).href,
    }),
  directories,
  path,
});

const cleanUp: CleanUpPhase = (request) => removeSpeedSides({ ...request, ports });

writeSpeedBaselineReport({
  process: host,
  outcome: runSpeedBaseline({
    ports,
    phases: {
      prepare: (request) =>
        writeSpeedSides({
          ...request,
          headRoot: honeRoot,
          stages: {
            readTargetTree: (target) => readTargetTree({ ...target, ports }),
            writeTarballs: (tarballs) => writeTarballs({ ...tarballs, ports }),
            writeSideInstalls: (installs) =>
              writeSideInstalls({
                ...installs,
                writeSideInstall: (side) => writeSideInstall({ ...side, ports }),
              }),
            writeSideTrees: (sides) =>
              writeSideTrees({
                ...sides,
                writeSideTree: (side) => writeSideTree({ ...side, ports: sideTreePorts }),
              }),
            cleanUp,
          },
        }),
      measure: (request) =>
        runSpeedPairs({
          installs: request.installs,
          trees: request.trees,
          pairCount: request.pairCount,
          runSample: (sample) =>
            runSpeedSample({
              ...sample,
              stages: sampleStages,
              repo: request.repo,
              tree: sample.tree,
              baseRevision: request.baseRevision,
            }),
        }),
      count: (request) =>
        countOxlintLaunches({
          ...request,
          stages: {
            writeSample: sampleStages.writeSample,
            removeSample: sampleStages.removeSample,
            countLaunches: oxlintLaunches.count,
          },
        }),
      cleanUp,
    },
    pairCount: PAIR_COUNT,
  }),
});
