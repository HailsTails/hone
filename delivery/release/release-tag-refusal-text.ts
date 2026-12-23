import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import type { ReleaseTagRefusal } from "./release-tag.ts";
import { mapRemoteTagsRefusalToFields } from "./remote-tags-refusal-text.ts";

const RELEASE_TAG_REFUSAL_FIELDS: FailureFieldsTable<ReleaseTagRefusal, unknown> = {
  "remote-tag-line-unread": ({ failure }) => mapRemoteTagsRefusalToFields({ refusal: failure }),
  "tag-absent": ({ failure }) => [
    `the remote has no tag ${failure.tag} after the release was created, so nothing is staged on npm.`,
  ],
  "tag-names-other-commit": ({ failure }) => [
    `the remote's tag ${failure.tag} names ${failure.tagCommit}, not this run's commit ${failure.commit}: the tag was made outside this workflow while it ran, and the GitHub release ${failure.tag} now holds this run's tarball on it. Nothing is staged on npm. Delete the GitHub release ${failure.tag}, then release a new version with a new release pull request rather than re-running this run.`,
  ],
};

export const mapReleaseTagRefusalToText = (request: {
  readonly refusal: ReleaseTagRefusal;
}): string =>
  mapFailureToFields({
    table: RELEASE_TAG_REFUSAL_FIELDS,
    wording: { failure: request.refusal },
  }).join(" ");
