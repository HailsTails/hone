import { z } from "zod";

import type { Result } from "../../../../domain/result.ts";
import type {
  PeerKind,
  RunnerFailure,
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

export const NOT_INSTALLED = "not installed";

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

export type PeerState =
  | { readonly kind: "not-installed" }
  | { readonly kind: "unsupported-version"; readonly version: string }
  | { readonly kind: "unloadable"; readonly detail: string };

type ShadowedPeer = Extract<RunnerFailure, { readonly kind: "toolchain-shadowed" }>;

export type PeerFailure =
  | { readonly kind: "peer-unavailable"; readonly state: PeerState }
  | ShadowedPeer;

const NOT_INSTALLED_STATE: PeerState = { kind: "not-installed" };

const mapPeerStateToFound = (state: PeerState): string => {
  switch (state.kind) {
    case "not-installed":
      return NOT_INSTALLED;
    case "unsupported-version":
      return state.version;
    case "unloadable":
      return `unloadable: ${state.detail}`;
  }
};

export const createUnavailablePeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly state: PeerState;
}): UnavailablePeer => ({
  packageName: request.requirement.packageName,
  peer: request.requirement.peer,
  supported: supportedRange({ requirement: request.requirement }),
  found: mapPeerStateToFound(request.state),
});

export const mapPeerFailureToRunnerFailure = (request: {
  readonly requirement: ToolchainRequirement;
  readonly failure: PeerFailure;
}): RunnerFailure =>
  request.failure.kind === "peer-unavailable"
    ? {
        kind: "toolchain-unavailable",
        peers: [createUnavailablePeer({ ...request, state: request.failure.state })],
      }
    : request.failure;

const unavailable = (state: PeerState): Result<never, PeerFailure> => ({
  outcome: "failed",
  error: { kind: "peer-unavailable", state },
});

const unavailablePeersOf = (request: {
  readonly failure: RunnerFailure;
}): readonly UnavailablePeer[] =>
  request.failure.kind === "toolchain-unavailable" ? request.failure.peers : [];

export const gatheredPeerFailure = (request: {
  readonly failures: readonly [RunnerFailure, ...RunnerFailure[]];
}): RunnerFailure => {
  const otherFailure = request.failures.find((failure) => failure.kind !== "toolchain-unavailable");
  if (otherFailure !== undefined) {
    return otherFailure;
  }
  const [first, ...rest] = request.failures.flatMap((failure) => unavailablePeersOf({ failure }));
  return first === undefined
    ? request.failures[0]
    : { kind: "toolchain-unavailable", peers: [first, ...rest] };
};

const thrownState = (request: {
  readonly thrown: unknown;
  readonly packageName: string;
}): PeerState => {
  const parsed = moduleErrorSchema.safeParse(request.thrown);
  if (
    parsed.success &&
    parsed.data.code === MODULE_NOT_FOUND &&
    parsed.data.message.includes(`'${request.packageName}'`)
  ) {
    return NOT_INSTALLED_STATE;
  }
  const detail = request.thrown instanceof Error ? request.thrown.message : String(request.thrown);
  return { kind: "unloadable", detail };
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

type FoundPeer<Module> = { readonly loaded: Module; readonly version: string };

type PeerLoad<Module> = Promise<Result<Module, PeerFailure>>;

const supportedPeer = <Module>(request: {
  readonly requirement: ToolchainRequirement;
  readonly found: FoundPeer<Module>;
}): Result<Module, PeerFailure> =>
  versionSupport({ requirement: request.requirement, version: request.found.version }) ===
  "supported"
    ? { outcome: "ok", value: request.found.loaded }
    : unavailable({ kind: "unsupported-version", version: request.found.version });

const thrownPeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly thrown: unknown;
}): Result<never, PeerFailure> =>
  unavailable(
    thrownState({ thrown: request.thrown, packageName: request.requirement.packageName }),
  );

const versionedPeer = <Module>(request: PeerRequest<Module>): PeerLoad<Module> =>
  Promise.resolve()
    .then(request.load)
    .then((loaded): FoundPeer<Module> => ({ loaded, version: request.versionOf(loaded) }))
    .then(
      (found) => supportedPeer({ requirement: request.requirement, found }),
      (thrown: unknown) => thrownPeer({ requirement: request.requirement, thrown }),
    );

const shadowedPeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
  readonly resolved: string;
}): Result<never, PeerFailure> => ({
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
): PeerLoad<Module> =>
  shadowingOf({ resolved: request.resolved, location: request.location }) === "shadowed"
    ? Promise.resolve(shadowedPeer(request))
    : versionedPeer(request);

const unlocatedPeer = (unlocatable: PackageUnlocatable): Result<never, PeerFailure> =>
  unavailable({ kind: "unloadable", detail: `${unlocatable.url} (${unlocatable.detail})` });

const locatedPeer = <Module>(
  request: PeerRequest<Module> & { readonly located: Result<string, PackageUnlocatable> },
): PeerLoad<Module> =>
  request.located.outcome === "ok"
    ? placedPeer({ ...request, resolved: request.located.value })
    : Promise.resolve(unlocatedPeer(request.located.error));

const installedAt = (request: {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
  readonly located: Result<string, PackageUnlocatable>;
}): Result<null, PeerFailure> => {
  if (request.located.outcome === "failed") {
    return unlocatedPeer(request.located.error);
  }
  return shadowingOf({ resolved: request.located.value, location: request.location }) === "shadowed"
    ? shadowedPeer({ ...request, resolved: request.located.value })
    : { outcome: "ok", value: null };
};

const mapPeerLoadToRunnerResult = <Value>(request: {
  readonly requirement: ToolchainRequirement;
  readonly loaded: Result<Value, PeerFailure>;
}): Result<Value, RunnerFailure> =>
  request.loaded.outcome === "ok"
    ? request.loaded
    : {
        outcome: "failed",
        error: mapPeerFailureToRunnerFailure({
          requirement: request.requirement,
          failure: request.loaded.error,
        }),
      };

export const installedPeer = (request: {
  readonly requirement: ToolchainRequirement;
  readonly location: PackageLocationPort;
}): Promise<Result<null, RunnerFailure>> =>
  Promise.resolve()
    .then(() => request.location.locate({ packageName: request.requirement.packageName }))
    .then(
      (located) => installedAt({ ...request, located }),
      (thrown: unknown) => thrownPeer({ requirement: request.requirement, thrown }),
    )
    .then((loaded) => mapPeerLoadToRunnerResult({ requirement: request.requirement, loaded }));

export const loadPeer = <Module>(request: PeerRequest<Module>): PeerLoad<Module> =>
  Promise.resolve()
    .then(() => request.location.locate({ packageName: request.requirement.packageName }))
    .then(
      (located) => locatedPeer({ ...request, located }),
      (thrown: unknown) => thrownPeer({ requirement: request.requirement, thrown }),
    );

export const loadedPeer = <Module>(
  request: PeerRequest<Module>,
): Promise<Result<Module, RunnerFailure>> =>
  loadPeer(request).then((loaded) =>
    mapPeerLoadToRunnerResult({ requirement: request.requirement, loaded }),
  );
