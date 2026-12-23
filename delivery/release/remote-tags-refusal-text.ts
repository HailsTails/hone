import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import type { RemoteTagsRefusal } from "./release-state.ts";

const REMOTE_TAGS_REFUSAL_FIELDS: FailureFieldsTable<RemoteTagsRefusal, unknown> = {
  "remote-tag-line-unread": ({ failure }) => [
    `cannot read the remote's tags: ${JSON.stringify(failure.line)} is not a git ls-remote tag line`,
  ],
};

export const mapRemoteTagsRefusalToFields = (request: {
  readonly refusal: RemoteTagsRefusal;
}): readonly string[] =>
  mapFailureToFields({ table: REMOTE_TAGS_REFUSAL_FIELDS, wording: { failure: request.refusal } });
