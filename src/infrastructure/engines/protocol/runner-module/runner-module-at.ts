import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { installFormOf, runnerModuleSegmentsOf } from "../../../node/modules/install-layout.ts";
import {
  createDefaultPackageLocationPort,
  type PackageLocationPort,
} from "../../../node/modules/package-location-port.ts";
import {
  ESLINT_REQUIREMENT,
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
} from "../toolchain/eslint-peer-requirements.ts";
import {
  gatheredPeerFailure,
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
};

const STATIC_PEERS: Readonly<Record<EngineId, StaticPeers>> = {
  walker: { located: [], typescript: "unread" },
  eslint: {
    located: [ESLINT_REQUIREMENT, TYPESCRIPT_ESLINT_PARSER_REQUIREMENT],
    typescript: "in-range",
  },
  oxlint: { located: [], typescript: "unread" },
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

export const createRunnerModuleAt =
  (ports: RunnerModulePeerPorts): RunnerModuleOf =>
  async (location) => {
    const checked = await checkStaticPeers({
      peers: STATIC_PEERS[location.mechanism],
      packages: ports.packageLocation({
        installRoot: location.installRoot,
        installForm: installFormOf({ moduleExtension: location.moduleExtension }),
      }),
      typescript: ports.typescript,
    });
    const [failure, ...failures] = checked.flatMap((peer) =>
      peer.outcome === "failed" ? [peer.error] : [],
    );
    if (failure !== undefined) {
      return {
        outcome: "failed",
        error: gatheredPeerFailure({ failures: [failure, ...failures] }),
      };
    }
    return location.modules.load({
      path: location.path.join({
        segments: runnerModuleSegmentsOf({
          installRoot: location.installRoot,
          mechanism: location.mechanism,
          moduleExtension: location.moduleExtension,
        }),
      }),
    });
  };

export const runnerModuleAt: RunnerModuleOf = createRunnerModuleAt({
  packageLocation: createDefaultPackageLocationPort,
  typescript: loadInstalledTypescript,
});
