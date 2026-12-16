import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import { installFormOf, runnerModuleSegmentsOf } from "../../../node/modules/install-layout.ts";
import {
  createDefaultPackageLocationPort,
  type PackageLocationPort,
} from "../../../node/modules/package-location-port.ts";
import { ESLINT_REQUIREMENT } from "../toolchain/eslint-peer-requirements.ts";
import {
  gatheredPeerFailure,
  installedPeer,
  type ToolchainRequirement,
} from "../toolchain/toolchain-requirement.ts";

const STATIC_PEERS: Readonly<Record<EngineId, readonly ToolchainRequirement[]>> = {
  walker: [],
  eslint: [ESLINT_REQUIREMENT],
  oxlint: [],
};

export const createRunnerModuleAt =
  (ports: {
    readonly packageLocation: (options: {
      readonly installRoot: string;
      readonly installForm: PackageLocationPort["installForm"];
    }) => PackageLocationPort;
  }): RunnerModuleOf =>
  async (location) => {
    const packages = ports.packageLocation({
      installRoot: location.installRoot,
      installForm: installFormOf({ moduleExtension: location.moduleExtension }),
    });
    const installed = await Promise.all(
      STATIC_PEERS[location.mechanism].map((requirement) =>
        installedPeer({ requirement, location: packages }),
      ),
    );
    const [failure, ...failures] = installed.flatMap((peer) =>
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
});
