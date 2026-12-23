import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import type { ReleasedManifest, ReleaseStateRefusal } from "./release-state.ts";
import { mapRemoteTagsRefusalToFields } from "./remote-tags-refusal-text.ts";

const RELEASED_MANIFEST_TEXT: Readonly<Record<ReleasedManifest, string>> = {
  pushed: "package.json",
  previous: "the previous package.json",
};

const RELEASE_STATE_REFUSAL_FIELDS: FailureFieldsTable<ReleaseStateRefusal, unknown> = {
  "remote-tag-line-unread": ({ failure }) => mapRemoteTagsRefusalToFields({ refusal: failure }),
  "manifest-version-unread": ({ failure }) => [
    `${RELEASED_MANIFEST_TEXT[failure.manifest]} has no readable version: ${failure.failure.detail}`,
  ],
  "version-unreleasable": ({ failure }) => [
    `package.json's version ${failure.version} is not one this workflow releases: major.minor.patch, optionally followed by -<identifier>.<number>`,
  ],
  "tag-names-other-commit": ({ failure }) => [
    `the remote's tag ${failure.tag} names ${failure.tagCommit}, not this push's commit ${failure.commit}, so this push cannot release ${failure.version}: delete the tag if this workflow did not make it, or set package.json to a version with no tag.`,
  ],
};

export const mapReleaseStateRefusalToText = (request: {
  readonly refusal: ReleaseStateRefusal;
}): string =>
  mapFailureToFields({
    table: RELEASE_STATE_REFUSAL_FIELDS,
    wording: { failure: request.refusal },
  }).join(" ");
