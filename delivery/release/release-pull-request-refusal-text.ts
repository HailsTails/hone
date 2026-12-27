import { mapVersionToManifestField } from "../../src/infrastructure/package-manifest/manifest-version-field.ts";
import { mapGitFaultToText } from "../../src/infrastructure/printed-report/git-fault-text.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import { quoted } from "../../src/infrastructure/printed-report/printed-text.ts";
import { CHANGELOG_FILE } from "./changelog.ts";
import { MANIFEST_FILE } from "./release-files.ts";
import type { ReleasePullRequestRefusal, Restoration } from "./release-pull-request.ts";
import { RELEASE_TAG_PREFIX } from "./release-version.ts";

const RESTORATION_FIELDS: FailureFieldsTable<Restoration, unknown> = {
  "nothing-changed": () => ["nothing was changed"],
  restored: () => ["the files it had written are restored"],
  unrestored: ({ failure }) => [`restore ${failure.paths.join(" and ")} by hand`],
};

const mapMergeCountToText = (request: { readonly count: number }): string =>
  request.count === 1 ? "a merge commit" : `${request.count} merge commits`;

const RELEASE_PULL_REQUEST_REFUSAL_FIELDS: FailureFieldsTable<ReleasePullRequestRefusal, unknown> =
  {
    "script-unlocated": ({ failure }) => [`cannot locate the repository: ${failure.detail}`],
    "root-unresolved": ({ failure }) => [
      `cannot resolve the repository root ${failure.failure.path}`,
    ],
    "file-unread": ({ failure }) => [`cannot read ${failure.path}: ${failure.detail}`],
    "git-failed": ({ failure }) => [
      `${failure.failure.command} failed: ${mapGitFaultToText(failure.failure)}`,
    ],
    "history-merged": ({ failure }) => [
      `the commits since ${failure.tag} include ${mapMergeCountToText({ count: failure.merges.length })}, ${failure.merges.map((merge) => quoted({ text: merge })).join(", ")}, and a merge's other parent brings in changes this script cannot size from one line of subjects. Run it on a new branch at the tip of main, before anything is committed to it; if main itself holds a merge since the tag, prepare this release by hand.`,
    ],
    "release-tag-missing": () => [
      `no release tag ${RELEASE_TAG_PREFIX}<version> is merged into HEAD`,
    ],
    "line-unchanged": ({ failure }) => [
      `nothing is merged since ${failure.tag}, so the line has no change to size and there is nothing to release.`,
    ],
    "channel-unchanged": ({ failure }) => [
      `nothing is merged since ${failure.tag} and it stays on the ${failure.channel} channel, so there is nothing to release.`,
    ],
    "manifest-version-unread": ({ failure }) => [
      `${MANIFEST_FILE} has no readable version: ${failure.failure.detail}`,
    ],
    "manifest-version-moved": ({ failure }) => [
      `${MANIFEST_FILE} is at ${failure.manifestVersion}, not ${failure.tag}'s ${failure.releasedVersion}, so a release is already prepared or the tag is missing.`,
    ],
    "version-field-not-once": ({ failure }) => [
      `${MANIFEST_FILE} does not hold ${mapVersionToManifestField({ version: failure.version })} exactly once`,
    ],
    "section-present": ({ failure }) => [
      `${CHANGELOG_FILE} already has a section for ${failure.version}`,
    ],
    "group-unfoldable": ({ failure }) => [
      `${failure.heading} has a group, ${failure.group}, that cannot be folded`,
    ],
    "line-unfoldable": ({ failure }) => [
      `${failure.heading} has a line, ${quoted({ text: failure.line })}, that cannot be folded`,
    ],
    "file-unwritten": ({ failure }) => [
      `cannot write ${failure.path}: ${failure.detail}; ${mapFailureToFields({ table: RESTORATION_FIELDS, wording: { failure: failure.restoration } }).join(" ")}`,
    ],
  };

export const mapReleasePullRequestRefusalToText = (request: {
  readonly refusal: ReleasePullRequestRefusal;
}): string =>
  mapFailureToFields({
    table: RELEASE_PULL_REQUEST_REFUSAL_FIELDS,
    wording: { failure: request.refusal },
  }).join(" ");
