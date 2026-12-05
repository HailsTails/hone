import type { BaseRefusal } from "../../../domain/repository/base-refusal.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const BASE_REFUSAL_FIELDS: FailureFieldsTable<BaseRefusal, object> = {
  "target-unreadable": ({ failure }) => [
    failure.kind,
    failure.target,
    "is not a commit in this clone; fetch it, and for a remote's default branch run git remote set-head <remote> --auto",
  ],
  "target-without-merge-base": ({ failure }) => [
    failure.kind,
    failure.target,
    "shares no history with HEAD in this clone; in a shallow clone, run git fetch --unshallow <remote>",
  ],
  "landing-outside-history": ({ failure }) => [
    failure.kind,
    failure.revision,
    "is not in HEAD's history, so no-new-findings cannot hold debt to its count there; give --base-revision the commit this change lands on",
  ],
};

export const mapBaseRefusalToFields = (request: {
  readonly failure: BaseRefusal;
}): readonly string[] => mapFailureToFields({ table: BASE_REFUSAL_FIELDS, wording: request });
