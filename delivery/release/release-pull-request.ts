import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { CommitRecord, GitHistoryPort } from "../../src/application/ports/git-port.ts";
import type { PathPort, UnresolvablePath } from "../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { GitFailure } from "../../src/domain/repository/git-failure.ts";
import type { Result } from "../../src/domain/result.ts";
import { mapVersionToManifestField } from "../../src/infrastructure/package-manifest/manifest-version-field.ts";
import { quoted } from "../../src/infrastructure/printed-report/printed-text.ts";
import { type ChangeEntry, changeEntryOf } from "../commit-subject/conventional-subject.ts";
import {
  type ManifestFailure,
  packageVersionOf,
} from "../packaging/published-manifest/published-manifest.ts";
import {
  CHANGELOG_FILE,
  type ChangelogRefusal,
  changelogGroupOf,
  createFoldedChangelog,
} from "./changelog.ts";
import { MANIFEST_FILE } from "./release-files.ts";
import { mapReleasePullRequestRefusalToText } from "./release-pull-request-refusal-text.ts";
import {
  changeSizeOf,
  channelOf,
  nextVersionOf,
  RELEASE_CHANNELS,
  RELEASE_TAG_PREFIX,
  type Release,
  type ReleaseChannel,
  type ReleaseLine,
  type ReleaseLineRefusal,
  mapTagsToReleaseLine,
  type ReleaseSize,
  releaseSizeOf,
  versionText,
} from "./release-version.ts";

export type ReleasePullRequestPorts = {
  readonly process: ProcessPort;
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly history: GitHistoryPort;
  readonly moduleUrl: string;
};

export type Restoration =
  | { readonly kind: "nothing-changed" }
  | { readonly kind: "restored" }
  | { readonly kind: "unrestored"; readonly paths: readonly string[] };

export type ReleasePullRequestRefusal =
  | { readonly kind: "script-unlocated"; readonly url: string; readonly detail: string }
  | { readonly kind: "root-unresolved"; readonly failure: UnresolvablePath }
  | { readonly kind: "file-unread"; readonly path: string; readonly detail: string }
  | { readonly kind: "git-failed"; readonly failure: GitFailure }
  | { readonly kind: "history-merged"; readonly tag: string; readonly merges: readonly string[] }
  | ReleaseLineRefusal
  | { readonly kind: "line-unchanged"; readonly tag: string }
  | { readonly kind: "channel-unchanged"; readonly tag: string; readonly channel: ReleaseChannel }
  | { readonly kind: "manifest-version-unread"; readonly failure: ManifestFailure }
  | {
      readonly kind: "manifest-version-moved";
      readonly manifestVersion: string;
      readonly tag: string;
      readonly releasedVersion: string;
    }
  | { readonly kind: "version-field-not-once"; readonly version: string }
  | ChangelogRefusal
  | {
      readonly kind: "file-unwritten";
      readonly path: string;
      readonly detail: string;
      readonly restoration: Restoration;
    };

type Prepared<Value> = Result<Value, ReleasePullRequestRefusal>;

type PreparedFile = { readonly path: string; readonly text: string };

type RepositoryFiles = {
  readonly changelog: PreparedFile;
  readonly manifest: PreparedFile;
};

type MergedHistory = {
  readonly line: ReleaseLine;
  readonly entries: readonly ChangeEntry[];
  readonly lineEntries: readonly ChangeEntry[];
};

type NextRelease = {
  readonly from: Release;
  readonly sizedFrom: Release;
  readonly version: string;
  readonly size: ReleaseSize;
  readonly channel: ReleaseChannel;
  readonly entries: readonly ChangeEntry[];
  readonly lineEntries: readonly ChangeEntry[];
};

type FileUpdate = { readonly path: string; readonly original: string; readonly updated: string };

type PreparedUpdates = { readonly updates: readonly FileUpdate[]; readonly folded: number };

export type PreparedRelease = NextRelease & PreparedUpdates;

type WriteFailure = {
  readonly path: string;
  readonly detail: string;
  readonly written: readonly FileUpdate[];
};

const COMMAND = "release-pull-request";

const USAGE = `usage: ${COMMAND} [pre-release|stable]\n`;

const FOLDERS_BETWEEN_REPOSITORY_ROOT_AND_SCRIPT = 2;

const readRepositoryRoot = (request: ReleasePullRequestPorts): Prepared<AbsolutePath> => {
  const script = request.path.fromFileUrl({ url: request.moduleUrl });
  if (script.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "script-unlocated", url: script.error.url, detail: script.error.detail },
    };
  }
  const root = request.path.resolve({
    path: Array.from({ length: FOLDERS_BETWEEN_REPOSITORY_ROOT_AND_SCRIPT + 1 }).reduce<string>(
      (path) => request.path.directoryOf({ path }),
      script.value,
    ),
  });
  return root.outcome === "failed"
    ? { outcome: "failed", error: { kind: "root-unresolved", failure: root.error } }
    : root;
};

const readPreparedFile = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Prepared<PreparedFile> => {
  const read = request.fileText.read({ path: request.path });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unread", path: read.error.path, detail: read.error.detail },
      }
    : { outcome: "ok", value: { path: request.path, text: read.value } };
};

const readRepositoryFiles = (
  request: ReleasePullRequestPorts & { readonly repoRoot: AbsolutePath },
): Prepared<RepositoryFiles> => {
  const manifest = readPreparedFile({
    fileText: request.fileText,
    path: request.path.join({ segments: [request.repoRoot, MANIFEST_FILE] }),
  });
  if (manifest.outcome === "failed") {
    return manifest;
  }
  const changelog = readPreparedFile({
    fileText: request.fileText,
    path: request.path.join({ segments: [request.repoRoot, CHANGELOG_FILE] }),
  });
  return changelog.outcome === "failed"
    ? changelog
    : { outcome: "ok", value: { changelog: changelog.value, manifest: manifest.value } };
};

const SINGLE_PARENT = 1;

const firstLineOf = (request: { readonly message: string }): string =>
  request.message.split("\n", 1).join("");

const createLinearMessages = (request: {
  readonly commits: readonly CommitRecord[];
  readonly release: Release;
}): Prepared<readonly string[]> => {
  const merges = request.commits.filter((commit) => commit.parentCount > SINGLE_PARENT);
  if (merges.length === 0) {
    return { outcome: "ok", value: request.commits.map((commit) => commit.message) };
  }
  return {
    outcome: "failed",
    error: {
      kind: "history-merged",
      tag: request.release.tag,
      merges: merges.map((merge) => firstLineOf({ message: merge.message })),
    },
  };
};

const readChangeEntries = (request: {
  readonly history: GitHistoryPort;
  readonly repoRoot: AbsolutePath;
  readonly release: Release;
}): Prepared<readonly ChangeEntry[]> => {
  const commits = request.history.commitsAfter({
    repoRoot: request.repoRoot,
    revision: request.release.tag,
  });
  if (commits.outcome === "failed") {
    return { outcome: "failed", error: { kind: "git-failed", failure: commits.error } };
  }
  const messages = createLinearMessages({ commits: commits.value, release: request.release });
  return messages.outcome === "failed"
    ? messages
    : { outcome: "ok", value: messages.value.map((message) => changeEntryOf({ message })) };
};

const readMergedHistory = (request: {
  readonly history: GitHistoryPort;
  readonly repoRoot: AbsolutePath;
}): Prepared<MergedHistory> => {
  const tags = request.history.mergedTags({
    repoRoot: request.repoRoot,
    pattern: `${RELEASE_TAG_PREFIX}*`,
  });
  if (tags.outcome === "failed") {
    return { outcome: "failed", error: { kind: "git-failed", failure: tags.error } };
  }
  const line = mapTagsToReleaseLine({ tags: tags.value });
  if (line.outcome === "failed") {
    return line;
  }
  const entries = readChangeEntries({ ...request, release: line.value.latest });
  if (entries.outcome === "failed") {
    return entries;
  }
  const lineEntries = readChangeEntries({ ...request, release: line.value.start });
  return lineEntries.outcome === "failed"
    ? lineEntries
    : {
        outcome: "ok",
        value: { line: line.value, entries: entries.value, lineEntries: lineEntries.value },
      };
};

const mapHistoryToNextRelease = (request: {
  readonly history: MergedHistory;
  readonly requestedChannel: ReleaseChannel | undefined;
}): Prepared<NextRelease> => {
  const { line, entries, lineEntries } = request.history;
  const size = releaseSizeOf({ entries: lineEntries });
  const latestChannel = channelOf({ version: line.latest.version });
  const channel = request.requestedChannel ?? latestChannel;
  if (size === "nothing") {
    return { outcome: "failed", error: { kind: "line-unchanged", tag: line.start.tag } };
  }
  if (entries.length === 0 && channel === latestChannel) {
    return {
      outcome: "failed",
      error: { kind: "channel-unchanged", tag: line.latest.tag, channel },
    };
  }
  const version = versionText({
    version: nextVersionOf({ current: line.latest.version, size, channel }),
  });
  return {
    outcome: "ok",
    value: {
      from: line.latest,
      sizedFrom: line.start,
      version,
      size,
      channel,
      entries,
      lineEntries,
    },
  };
};

const mapManifestToReleasedVersion = (request: {
  readonly manifest: string;
  readonly release: Release;
}): Prepared<string> => {
  const manifestVersion = packageVersionOf({ developmentManifest: request.manifest });
  if (manifestVersion.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "manifest-version-unread", failure: manifestVersion.error },
    };
  }
  const releasedVersion = versionText({ version: request.release.version });
  return manifestVersion.value === releasedVersion
    ? { outcome: "ok", value: releasedVersion }
    : {
        outcome: "failed",
        error: {
          kind: "manifest-version-moved",
          manifestVersion: manifestVersion.value,
          tag: request.release.tag,
          releasedVersion,
        },
      };
};

const createVersionedManifest = (request: {
  readonly manifest: string;
  readonly from: string;
  readonly to: string;
}): Prepared<string> => {
  const field = mapVersionToManifestField({ version: request.from });
  const pieces = request.manifest.split(field);
  return pieces.length === 2
    ? { outcome: "ok", value: pieces.join(mapVersionToManifestField({ version: request.to })) }
    : { outcome: "failed", error: { kind: "version-field-not-once", version: request.from } };
};

const createFileUpdates = (request: {
  readonly next: NextRelease;
  readonly files: RepositoryFiles;
}): Prepared<PreparedUpdates> => {
  const releasedVersion = mapManifestToReleasedVersion({
    manifest: request.files.manifest.text,
    release: request.next.from,
  });
  if (releasedVersion.outcome === "failed") {
    return releasedVersion;
  }
  const changelog = createFoldedChangelog({
    changelog: request.files.changelog.text,
    version: request.next.version,
    channel: request.next.channel,
    entries: request.next.entries,
  });
  if (changelog.outcome === "failed") {
    return changelog;
  }
  const manifest = createVersionedManifest({
    manifest: request.files.manifest.text,
    from: releasedVersion.value,
    to: request.next.version,
  });
  return manifest.outcome === "failed"
    ? manifest
    : {
        outcome: "ok",
        value: {
          updates: [
            {
              path: request.files.changelog.path,
              original: request.files.changelog.text,
              updated: changelog.value.text,
            },
            {
              path: request.files.manifest.path,
              original: request.files.manifest.text,
              updated: manifest.value,
            },
          ],
          folded: changelog.value.folded,
        },
      };
};

const readPreparedRelease = (
  request: ReleasePullRequestPorts & { readonly requestedChannel: ReleaseChannel | undefined },
): Prepared<PreparedRelease> => {
  const repoRoot = readRepositoryRoot(request);
  if (repoRoot.outcome === "failed") {
    return repoRoot;
  }
  const history = readMergedHistory({ history: request.history, repoRoot: repoRoot.value });
  if (history.outcome === "failed") {
    return history;
  }
  const next = mapHistoryToNextRelease({
    history: history.value,
    requestedChannel: request.requestedChannel,
  });
  if (next.outcome === "failed") {
    return next;
  }
  const files = readRepositoryFiles({ ...request, repoRoot: repoRoot.value });
  if (files.outcome === "failed") {
    return files;
  }
  const updates = createFileUpdates({ next: next.value, files: files.value });
  return updates.outcome === "failed"
    ? updates
    : { outcome: "ok", value: { ...next.value, ...updates.value } };
};

const writeUpdates = (request: {
  readonly fileText: FileTextPort;
  readonly updates: readonly FileUpdate[];
}): Result<readonly FileUpdate[], WriteFailure> =>
  request.updates.reduce<Result<readonly FileUpdate[], WriteFailure>>(
    (soFar, update) => {
      if (soFar.outcome === "failed") {
        return soFar;
      }
      const written = request.fileText.write({ path: update.path, text: update.updated });
      return written.outcome === "failed"
        ? {
            outcome: "failed",
            error: { path: written.error.path, detail: written.error.detail, written: soFar.value },
          }
        : { outcome: "ok", value: [...soFar.value, update] };
    },
    { outcome: "ok", value: [] },
  );

const writeOriginals = (request: {
  readonly fileText: FileTextPort;
  readonly written: readonly FileUpdate[];
}): Restoration => {
  if (request.written.length === 0) {
    return { kind: "nothing-changed" };
  }
  const unrestored = request.written.flatMap((update) =>
    request.fileText.write({ path: update.path, text: update.original }).outcome === "failed"
      ? [update.path]
      : [],
  );
  return unrestored.length === 0 ? { kind: "restored" } : { kind: "unrestored", paths: unrestored };
};

export const writeReleaseFiles = (
  request: ReleasePullRequestPorts & { readonly requestedChannel: ReleaseChannel | undefined },
): Prepared<PreparedRelease> => {
  const prepared = readPreparedRelease(request);
  if (prepared.outcome === "failed") {
    return prepared;
  }
  const written = writeUpdates({ fileText: request.fileText, updates: prepared.value.updates });
  return written.outcome === "ok"
    ? prepared
    : {
        outcome: "failed",
        error: {
          kind: "file-unwritten",
          path: written.error.path,
          detail: written.error.detail,
          restoration: writeOriginals({
            fileText: request.fileText,
            written: written.error.written,
          }),
        },
      };
};

const subjectCountText = (request: { readonly count: number }): string =>
  `${request.count} ${request.count === 1 ? "subject" : "subjects"}`;

const foldedText = (request: { readonly folded: number }): string =>
  request.folded === 0
    ? ""
    : ` and ${request.folded} ${request.folded === 1 ? "entry" : "entries"} folded from its pre-releases`;

const summaryOf = (request: { readonly prepared: PreparedRelease }): string =>
  `${COMMAND}: ${versionText({ version: request.prepared.from.version })} to ${request.prepared.version}, a ${request.prepared.size} change on the ${request.prepared.channel} channel, sized from ${subjectCountText({ count: request.prepared.lineEntries.length })} since ${request.prepared.sizedFrom.tag}, with ${subjectCountText({ count: request.prepared.entries.length })} since ${request.prepared.from.tag}${foldedText({ folded: request.prepared.folded })} in its section. ${CHANGELOG_FILE} and ${MANIFEST_FILE} are updated in the working tree; no tag was made and nothing was published.\n`;

const unclassifiedWarningsOf = (request: {
  readonly entries: readonly ChangeEntry[];
}): readonly string[] =>
  request.entries.flatMap((entry) =>
    entry.kind === "unclassified"
      ? [
          `${COMMAND}: ${quoted({ text: entry.subject })} is not a conventional subject; it is listed under ${changelogGroupOf({ entry })} and counted as a ${changeSizeOf({ entry })}.\n`,
        ]
      : [],
  );

export const runReleasePullRequest = (request: ReleasePullRequestPorts): void => {
  const [channelArgument, ...unexpectedArguments] = request.process.arguments;
  const requestedChannel = RELEASE_CHANNELS.find((channel) => channel === channelArgument);
  if (
    unexpectedArguments.length > 0 ||
    (channelArgument !== undefined && requestedChannel === undefined)
  ) {
    request.process.writeError({ text: USAGE });
    request.process.exitWith({ code: 2 });
    return;
  }
  const prepared = writeReleaseFiles({ ...request, requestedChannel });
  if (prepared.outcome === "failed") {
    request.process.writeError({
      text: `${COMMAND}: ${mapReleasePullRequestRefusalToText({ refusal: prepared.error })}\n`,
    });
    request.process.exitWith({ code: 1 });
    return;
  }
  unclassifiedWarningsOf({ entries: prepared.value.entries }).forEach((warning) => {
    request.process.writeError({ text: warning });
  });
  request.process.writeOut({ text: summaryOf({ prepared: prepared.value }) });
  request.process.exitWith({ code: 0 });
};
