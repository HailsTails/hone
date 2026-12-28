import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { installFormOf, createRunnerModuleSegments } from "../../../node/modules/install-layout.ts";
import {
  createDefaultPackageLocationPort,
  type PackageLocationPort,
} from "../../../node/modules/package-location-port.ts";
import {
  ESLINT_REQUIREMENT,
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
  TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
} from "../toolchain/eslint-peer-requirements.ts";
import {
  createGatheredFailures,
  installedPeer,
  loadedPeer,
  type ToolchainRequirement,
} from "../toolchain/toolchain-requirement.ts";
import {
  loadInstalledTypescript,
  TYPESCRIPT_REQUIREMENT,
  type TypescriptVersionModule,
} from "../toolchain/typescript-peer-requirement.ts";

type StaticPeers = {
  readonly located: readonly ToolchainRequirement[];
  readonly typescript: "in-range" | "unread";
  readonly reportedAlongside: readonly ToolchainRequirement[];
};

const STATIC_PEERS: Readonly<Record<EngineId, StaticPeers>> = {
  walker: { located: [], typescript: "unread", reportedAlongside: [] },
  eslint: {
    located: [ESLINT_REQUIREMENT, TYPESCRIPT_ESLINT_PARSER_REQUIREMENT],
    typescript: "in-range",
    reportedAlongside: [TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT],
  },
  oxlint: { located: [], typescript: "unread", reportedAlongside: [] },
  review: { located: [], typescript: "unread", reportedAlongside: [] },
};

type RunnerModulePeerPorts = {
  readonly packageLocation: (options: {
    readonly installRoot: string;
    readonly installForm: PackageLocationPort["installForm"];
  }) => PackageLocationPort;
  readonly typescript: () => Promise<TypescriptVersionModule>;
};

const checkStaticPeers = (request: {
  readonly peers: StaticPeers;
  readonly packages: PackageLocationPort;
  readonly typescript: RunnerModulePeerPorts["typescript"];
}): Promise<readonly Result<unknown, RunnerFailure>[]> =>
  Promise.all([
    ...request.peers.located.map((requirement) =>
      installedPeer({ requirement, location: request.packages }),
    ),
    ...(request.peers.typescript === "in-range"
      ? [
          loadedPeer({
            requirement: TYPESCRIPT_REQUIREMENT,
            location: request.packages,
            load: request.typescript,
            versionOf: (typescript) => typescript.default.version,
          }),
        ]
      : []),
  ]);

const listFailures = (
  checked: readonly Result<unknown, RunnerFailure>[],
): readonly RunnerFailure[] =>
  checked.flatMap((peer) => (peer.outcome === "failed" ? [peer.error] : []));

export const createRunnerModuleAt =
  (ports: RunnerModulePeerPorts): RunnerModuleOf =>
  async (location) => {
    const peers = STATIC_PEERS[location.engine];
    const packages = ports.packageLocation({
      installRoot: location.installRoot,
      installForm: installFormOf({ moduleExtension: location.moduleExtension }),
    });
    const [failure, ...failures] = listFailures(
      await checkStaticPeers({ peers, packages, typescript: ports.typescript }),
    );
    if (failure !== undefined) {
      const alongside = peers.reportedAlongside.map((requirement) =>
        installedPeer({ requirement, location: packages }),
      );
      return {
        outcome: "failed",
        error: {
          kind: "engine-failed",
          engine: location.engine,
          failures: createGatheredFailures({
            failures: [failure, ...failures, ...listFailures(await Promise.all(alongside))],
          }),
        },
      };
    }
    return location.modules.load({
      path: location.path.join({
        segments: createRunnerModuleSegments({
          installRoot: location.installRoot,
          engine: location.engine,
          moduleExtension: location.moduleExtension,
        }),
      }),
    });
  };

export const runnerModuleAt: RunnerModuleOf = createRunnerModuleAt({
  packageLocation: createDefaultPackageLocationPort,
  typescript: loadInstalledTypescript,
});
