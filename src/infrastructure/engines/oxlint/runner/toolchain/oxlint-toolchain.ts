import { z } from "zod";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PackageManifestPort } from "../../../../../application/ports/host/package-manifest-port.ts";
import type { Result } from "../../../../../domain/result.ts";
import type {
  FoundPeer,
  RunnerFailure,
  UnavailablePeer,
} from "../../../../../domain/runner/runner-failure.ts";
import type { TypeNeed } from "../../../../../domain/runner/type-need.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultPackageManifestPort } from "../../../../node/modules/package-manifest-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import {
  ESLINT_REQUIREMENT,
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
  TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
} from "../../../protocol/toolchain/eslint-peer-requirements.ts";
import {
  supportedRange,
  versionSupport,
  type ToolchainRequirement,
} from "../../../protocol/toolchain/toolchain-requirement.ts";

const path = createDefaultPathPort({});
const versionSchema = z.object({ version: z.string() });

const OXLINT_REQUIREMENT: ToolchainRequirement = {
  packageName: "oxlint",
  peer: "optional",
  lines: [{ floor: "1.95.0", below: "2.0.0" }],
};

const TSGOLINT_REQUIREMENT: ToolchainRequirement = {
  packageName: "oxlint-tsgolint",
  peer: "optional",
  lines: [{ floor: "7.0.2008", below: "8.0.0" }],
};

const REUSED_RULE_PEER_REQUIREMENTS: readonly ToolchainRequirement[] = [
  ESLINT_REQUIREMENT,
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
  TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
];

export const OXLINT_RANGE = supportedRange({ requirement: OXLINT_REQUIREMENT });

export const TSGOLINT_RANGE = supportedRange({ requirement: TSGOLINT_REQUIREMENT });

const createUnavailable = (
  requirement: ToolchainRequirement,
  found: FoundPeer,
): UnavailablePeer => ({
  packageName: requirement.packageName,
  peer: requirement.peer,
  supported: supportedRange({ requirement }),
  found,
});

type ManifestPorts = {
  readonly text: Pick<FileTextPort, "read">;
  readonly manifests: PackageManifestPort;
};

export type OxlintToolchain = Result<string, RunnerFailure>;

const readFoundPeer = (text: string): FoundPeer => {
  const json = mapTextToJson({ text });
  if (json.outcome === "failed") return { state: "manifest-unparseable", detail: json.error };
  const version = versionSchema.safeParse(json.value);
  return version.success
    ? { state: "installed", version: version.data.version }
    : { state: "manifest-unversioned" };
};

const readManifest = (
  request: ManifestPorts & {
    readonly folder: string;
    readonly requirement: ToolchainRequirement;
  },
): Result<string, UnavailablePeer> => {
  const { folder, requirement } = request;
  const manifest = request.manifests.read({
    folder,
    packageName: requirement.packageName,
  });
  if (manifest.outcome === "failed")
    return { outcome: "failed", error: createUnavailable(requirement, { state: "not-installed" }) };
  const contents = request.text.read({ path: manifest.value });
  if (contents.outcome === "failed")
    return {
      outcome: "failed",
      error: createUnavailable(requirement, { state: "unloadable", detail: contents.error.detail }),
    };
  const found = readFoundPeer(contents.value);
  return found.state === "installed" &&
    versionSupport({ requirement, version: found.version }) === "supported"
    ? { outcome: "ok", value: manifest.value }
    : { outcome: "failed", error: createUnavailable(requirement, found) };
};

export const createReadOxlintToolchain =
  (ports: ManifestPorts) =>
  (request: {
    readonly folder: string;
    readonly peerFolders: readonly string[];
    readonly typeNeed: TypeNeed;
  }): OxlintToolchain => {
    const oxlint = readManifest({
      ...ports,
      folder: request.folder,
      requirement: OXLINT_REQUIREMENT,
    });
    const peers = [...new Set(request.peerFolders)].flatMap((folder) =>
      REUSED_RULE_PEER_REQUIREMENTS.map((requirement) =>
        readManifest({ ...ports, folder, requirement }),
      ),
    );
    const typed =
      request.typeNeed === "needs-types"
        ? [readManifest({ ...ports, folder: request.folder, requirement: TSGOLINT_REQUIREMENT })]
        : [];
    const unavailable = [...typed, ...peers].flatMap((peer) =>
      peer.outcome === "failed" ? [peer.error] : [],
    );
    const [first, ...rest] =
      oxlint.outcome === "failed" ? [oxlint.error, ...unavailable] : unavailable;
    if (first !== undefined)
      return {
        outcome: "failed",
        error: { kind: "toolchain-unavailable", peers: [first, ...rest] },
      };
    return oxlint.outcome === "failed"
      ? { outcome: "failed", error: { kind: "toolchain-unavailable", peers: [oxlint.error] } }
      : {
          outcome: "ok",
          value: path.join({
            segments: [path.directoryOf({ path: oxlint.value }), "bin", "oxlint"],
          }),
        };
  };

export const readOxlintToolchain = createReadOxlintToolchain({
  text: createDefaultFileTextPort({}),
  manifests: createDefaultPackageManifestPort({ path }),
});
