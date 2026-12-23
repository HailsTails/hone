import { z } from "zod";

import { failureDetailOf } from "../../../../domain/failure-detail.ts";
import { createNodeText } from "../../../../domain/process/node-text.ts";
import type { Result } from "../../../../domain/result.ts";
import type {
  FoundPeer,
  PeerKind,
  RunnerFailure,
  RunnerFailures,
  UnavailablePeer,
} from "../../../../domain/runner/runner-failure.ts";
import type {
  PackageLocationPort,
  PackageUnlocatable,
} from "../../../node/modules/package-location-port.ts";

export type ReleaseLine = {
  readonly floor: string;
  readonly below: string;
};

export type ReleaseRange = {
  readonly packageName: string;
  readonly lines: readonly ReleaseLine[];
};

export type ToolchainRequirement = ReleaseRange & { readonly peer: PeerKind };

export type PeerToolchain<Modules> = {
  readonly location: PackageLocationPort;
  readonly modules: Modules;
};

export type VersionSupport = "supported" | "unsupported";

type VersionParts = readonly [major: number, minor: number, patch: number];

type Placement = "inside-install" | "outside-install";

type Shadowing = "shadowed" | "unshadowed";

const RELEASE_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

const MODULE_NOT_FOUND = "ERR_MODULE_NOT_FOUND";

const BACKSLASH = /\\/g;

const moduleErrorSchema = z.object({ code: z.string(), message: z.string() });

const releaseParts = (request: { readonly version: string }): VersionParts | undefined => {
  const match = RELEASE_PATTERN.exec(request.version);
  return match === null ? undefined : [Number(match[1]), Number(match[2]), Number(match[3])];
};

const partsOrder = (request: {
  readonly left: VersionParts;
  readonly right: VersionParts;
}): number =>
  request.left[0] - request.right[0] ||
  request.left[1] - request.right[1] ||
  request.left[2] - request.right[2];

const lineSupport = (request: {
  readonly line: ReleaseLine;
  readonly found: VersionParts;
}): VersionSupport => {
  const floor = releaseParts({ version: request.line.floor });
  const below = releaseParts({ version: request.line.below });
  return floor !== undefined &&
    below !== undefined &&
    partsOrder({ left: request.found, right: floor }) >= 0 &&
    partsOrder({ left: request.found, right: below }) < 0
    ? "supported"
    : "unsupported";
};

export const versionSupport = (request: {
  readonly requirement: ReleaseRange;
  readonly version: string;
}): VersionSupport => {
  const found = releaseParts({ version: request.version });
  return found !== undefined &&
    request.requirement.lines.some((line) => lineSupport({ line, found }) === "supported")
    ? "supported"
    : "unsupported";
};

const lineRange = (request: { readonly line: ReleaseLine }): string => {
  const floor = releaseParts({ version: request.line.floor });
  return floor !== undefined && request.line.below === `${floor[0] + 1}.0.0`
    ? `^${request.line.floor}`
    : `>=${request.line.floor} <${request.line.below}`;
};

export const supportedRange = (request: { readonly requirement: ReleaseRange }): string =>
  request.requirement.lines.map((line) => lineRange({ line })).join(" || ");

const toolchainUnavailable = (request: {
  readonly requirement: ToolchainRequirement;
  readonly found: FoundPeer;
}): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: {
    kind: "toolchain-unavailable",
    peers: [
      {
        packageName: request.requirement.packageName,
        peer: request.requirement.peer,
        supported: supportedRange({ requirement: request.requirement }),
        found: request.found,
      },
    ],
  },
});

const mapFailureToUnavailablePeers = (request: {
  readonly failure: RunnerFailure;
}): readonly UnavailablePeer[] =>
  request.failure.kind === "toolchain-unavailable" ? request.failure.peers : [];

export const createGatheredFailures = (request: {
  readonly failures: RunnerFailures;
}): RunnerFailures => {
  const others = request.failures.filter((failure) => failure.kind !== "toolchain-unavailable");
  const [first, ...rest] = request.failures.flatMap((failure) =>
    mapFailureToUnavailablePeers({ failure }),
  );
  return first === undefined
    ? request.failures
    : [{ kind: "toolchain-unavailable", peers: [first, ...rest] }, ...others];
};

const thrownState = (request: {
  readonly thrown: unknown;
  readonly packageName: string;
}): FoundPeer => {
  const parsed = moduleErrorSchema.safeParse(request.thrown);
  if (!parsed.success) {
    return {
      state: "unloadable",
      cause: { kind: "unconverted", text: failureDetailOf({ thrown: request.thrown }) },
    };
  }
  if (
    parsed.data.code === MODULE_NOT_FOUND &&
    parsed.data.message.includes(`'${request.packageName}'`)
  ) {
    return { state: "not-installed" };
  }
  return { state: "unloadable", cause: createNodeText({ thrown: request.thrown }) };
};

const slashed = (request: { readonly path: string }): string =>
  request.path.replace(BACKSLASH, "/");

const placementOf = (request: {
  readonly location: string;
  readonly installRoot: string;
}): Placement =>
  slashed({ path: request.location }).startsWith(`${slashed({ path: request.installRoot })}/`)
    ? "inside-install"
    : "outside-install";

const shadowingOf = (request: {
  readonly resolved: string;
  readonly location: PackageLocationPort;
}): Shadowing =>
  request.location.installForm === "package" &&
  placementOf({ location: request.resolved, installRoot: request.location.installRoot }) ===
    "inside-install"
    ? "shadowed"
    : "unshadowed";

type PeerRequest<Module> = {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
  readonly load: () => Promise<Module>;
  readonly versionOf: (loaded: Module) => string;
};

type VersionedModule<Module> = { readonly loaded: Module; readonly version: string };

const supportedPeer = <Module>(request: {
  readonly requirement: ToolchainRequirement;
  readonly found: VersionedModule<Module>;
}): Result<Module, RunnerFailure> =>
  versionSupport({ requirement: request.requirement, version: request.found.version }) ===
  "supported"
    ? { outcome: "ok", value: request.found.loaded }
    : toolchainUnavailable({
        requirement: request.requirement,
        found: { state: "installed", version: request.found.version },
      });

const versionedPeer = <Module>(
  request: PeerRequest<Module>,
): Promise<Result<Module, RunnerFailure>> =>
  Promise.resolve()
    .then(request.load)
    .then((loaded): VersionedModule<Module> => ({ loaded, version: request.versionOf(loaded) }))
    .then(
      (found) => supportedPeer({ requirement: request.requirement, found }),
      (thrown: unknown) =>
        toolchainUnavailable({
          requirement: request.requirement,
          found: thrownState({ thrown, packageName: request.requirement.packageName }),
        }),
    );

const shadowedPeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
  readonly resolved: string;
}): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: {
    kind: "toolchain-shadowed",
    packageName: request.requirement.packageName,
    location: request.resolved,
    installRoot: request.location.installRoot,
  },
});

const placedPeer = <Module>(
  request: PeerRequest<Module> & { readonly resolved: string },
): Promise<Result<Module, RunnerFailure>> =>
  shadowingOf({ resolved: request.resolved, location: request.location }) === "shadowed"
    ? Promise.resolve(shadowedPeer(request))
    : versionedPeer(request);

const unlocatedPeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly unlocatable: PackageUnlocatable;
}): Result<never, RunnerFailure> =>
  toolchainUnavailable({
    requirement: request.requirement,
    found: {
      state: "unloadable",
      cause: {
        kind: "package-unlocatable",
        url: request.unlocatable.url,
        detail: request.unlocatable.detail,
      },
    },
  });

const locatedPeer = <Module>(
  request: PeerRequest<Module> & { readonly located: Result<string, PackageUnlocatable> },
): Promise<Result<Module, RunnerFailure>> =>
  request.located.outcome === "ok"
    ? placedPeer({ ...request, resolved: request.located.value })
    : Promise.resolve(
        unlocatedPeer({ requirement: request.requirement, unlocatable: request.located.error }),
      );

const installedAt = (request: {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
  readonly located: Result<string, PackageUnlocatable>;
}): Result<null, RunnerFailure> => {
  if (request.located.outcome === "failed") {
    return unlocatedPeer({ requirement: request.requirement, unlocatable: request.located.error });
  }
  return shadowingOf({ resolved: request.located.value, location: request.location }) === "shadowed"
    ? shadowedPeer({ ...request, resolved: request.located.value })
    : { outcome: "ok", value: null };
};

export const installedPeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
}): Promise<Result<null, RunnerFailure>> =>
  Promise.resolve()
    .then(() => request.location.locate({ packageName: request.requirement.packageName }))
    .then(
      (located) => installedAt({ ...request, located }),
      (thrown: unknown) =>
        toolchainUnavailable({
          requirement: request.requirement,
          found: thrownState({ thrown, packageName: request.requirement.packageName }),
        }),
    );

export const loadedPeer = <Module>(
  request: PeerRequest<Module>,
): Promise<Result<Module, RunnerFailure>> =>
  Promise.resolve()
    .then(() => request.location.locate({ packageName: request.requirement.packageName }))
    .then(
      (located) => locatedPeer({ ...request, located }),
      (thrown: unknown) =>
        toolchainUnavailable({
          requirement: request.requirement,
          found: thrownState({ thrown, packageName: request.requirement.packageName }),
        }),
    );
