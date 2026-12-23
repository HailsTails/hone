import { z } from "zod";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { Result } from "../../src/domain/result.ts";
import {
  type ManifestFailure,
  packageVersionOf,
} from "../packaging/published-manifest/published-manifest.ts";
import { MANIFEST_FILE } from "./release-files.ts";
import { mapReleaseStateRefusalToText } from "./release-state-refusal-text.ts";
import { createVersion, RELEASE_TAG_PREFIX } from "./release-version.ts";

export type ReleaseStateName = "version-unchanged" | "already-released" | "unreleased";

export type ReleaseState = { readonly tag: string; readonly state: ReleaseStateName };

type ReleaseStateRequest = {
  readonly commit: string;
  readonly manifest: string;
  readonly previousManifest: string;
  readonly remoteTags: string;
};

type VersionChange = { readonly version: string; readonly previousVersion: string };

export type RemoteTag = { readonly commit: string; readonly name: string };

export type RemoteTagsRefusal = { readonly kind: "remote-tag-line-unread"; readonly line: string };

export type ReleasedManifest = "pushed" | "previous";

export type ReleaseStateRefusal =
  | RemoteTagsRefusal
  | {
      readonly kind: "manifest-version-unread";
      readonly manifest: ReleasedManifest;
      readonly failure: ManifestFailure;
    }
  | { readonly kind: "version-unreleasable"; readonly version: string }
  | {
      readonly kind: "tag-names-other-commit";
      readonly tag: string;
      readonly tagCommit: string;
      readonly commit: string;
      readonly version: string;
    };

const COMMAND = "release-state";

const USAGE = `usage: ${COMMAND} <commit> <${MANIFEST_FILE}> <previous ${MANIFEST_FILE}> <git ls-remote tags>\n`;

const releaseStateArgumentsSchema = z.tuple([
  z.string().min(1),
  z.string(),
  z.string(),
  z.string(),
]);

const REMOTE_TAG_LINE = /^(?<commit>[0-9a-f]+)\trefs\/tags\/(?<name>.+)$/;

export const mapRemoteTagLinesToTags = (request: {
  readonly remoteTags: string;
}): Result<readonly RemoteTag[], RemoteTagsRefusal> =>
  request.remoteTags
    .split("\n")
    .filter((line) => line !== "")
    .reduce<Result<readonly RemoteTag[], RemoteTagsRefusal>>(
      (soFar, line) => {
        if (soFar.outcome === "failed") {
          return soFar;
        }
        const groups = REMOTE_TAG_LINE.exec(line)?.groups;
        return groups?.["commit"] === undefined || groups["name"] === undefined
          ? { outcome: "failed", error: { kind: "remote-tag-line-unread", line } }
          : {
              outcome: "ok",
              value: [...soFar.value, { commit: groups["commit"], name: groups["name"] }],
            };
      },
      { outcome: "ok", value: [] },
    );

const mapManifestToReleasableVersion = (request: {
  readonly manifest: string;
}): Result<string, ReleaseStateRefusal> => {
  const version = packageVersionOf({ developmentManifest: request.manifest });
  if (version.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "manifest-version-unread", manifest: "pushed", failure: version.error },
    };
  }
  return createVersion({ text: version.value }).outcome === "failed"
    ? { outcome: "failed", error: { kind: "version-unreleasable", version: version.value } }
    : version;
};

const createVersionChange = (
  request: ReleaseStateRequest,
): Result<VersionChange, ReleaseStateRefusal> => {
  const version = mapManifestToReleasableVersion({ manifest: request.manifest });
  if (version.outcome === "failed") {
    return version;
  }
  const previousVersion = packageVersionOf({ developmentManifest: request.previousManifest });
  return previousVersion.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "manifest-version-unread",
          manifest: "previous",
          failure: previousVersion.error,
        },
      }
    : { outcome: "ok", value: { version: version.value, previousVersion: previousVersion.value } };
};

const createChangedVersionState = (request: {
  readonly commit: string;
  readonly version: string;
  readonly tag: string;
  readonly remoteTags: string;
}): Result<ReleaseState, ReleaseStateRefusal> => {
  const remoteTags = mapRemoteTagLinesToTags({ remoteTags: request.remoteTags });
  if (remoteTags.outcome === "failed") {
    return remoteTags;
  }
  const existing = remoteTags.value.find((remoteTag) => remoteTag.name === request.tag);
  if (existing === undefined) {
    return { outcome: "ok", value: { tag: request.tag, state: "unreleased" } };
  }
  return existing.commit === request.commit
    ? { outcome: "ok", value: { tag: request.tag, state: "already-released" } }
    : {
        outcome: "failed",
        error: {
          kind: "tag-names-other-commit",
          tag: request.tag,
          tagCommit: existing.commit,
          commit: request.commit,
          version: request.version,
        },
      };
};

export const createReleaseState = (
  request: ReleaseStateRequest,
): Result<ReleaseState, ReleaseStateRefusal> => {
  const change = createVersionChange(request);
  if (change.outcome === "failed") {
    return change;
  }
  const tag = `${RELEASE_TAG_PREFIX}${change.value.version}`;
  return change.value.version === change.value.previousVersion
    ? { outcome: "ok", value: { tag, state: "version-unchanged" } }
    : createChangedVersionState({
        commit: request.commit,
        version: change.value.version,
        tag,
        remoteTags: request.remoteTags,
      });
};

const versionOfTag = (request: { readonly tag: string }): string =>
  request.tag.slice(RELEASE_TAG_PREFIX.length);

const explanationOf = (request: { readonly state: ReleaseState }): string => {
  const version = versionOfTag({ tag: request.state.tag });
  switch (request.state.state) {
    case "version-unchanged":
      return `this push leaves the version at ${version}, so it releases nothing.`;
    case "already-released":
      return `the remote's tag ${request.state.tag} already names this push's commit, so ${version} is released and this push releases nothing.`;
    case "unreleased":
      return `this push changes the version to ${version} and the remote has no tag ${request.state.tag}, so it releases it.`;
  }
};

export const runReleaseState = (request: { readonly process: ProcessPort }): void => {
  const parsed = releaseStateArgumentsSchema.safeParse(request.process.arguments);
  if (!parsed.success) {
    request.process.writeError({ text: USAGE });
    request.process.exitWith({ code: 2 });
    return;
  }
  const [commit, manifest, previousManifest, remoteTags] = parsed.data;
  const state = createReleaseState({ commit, manifest, previousManifest, remoteTags });
  if (state.outcome === "failed") {
    request.process.writeError({
      text: `${COMMAND}: ${mapReleaseStateRefusalToText({ refusal: state.error })}\n`,
    });
    request.process.exitWith({ code: 1 });
    return;
  }
  request.process.writeError({ text: `${COMMAND}: ${explanationOf({ state: state.value })}\n` });
  request.process.writeOut({ text: `tag=${state.value.tag}\nstate=${state.value.state}\n` });
  request.process.exitWith({ code: 0 });
};
