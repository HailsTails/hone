import { EVIDENCE_FIELDS } from "../../../domain/records/upgrade/discipline-exceptions/exception-baseline.ts";
import type { InvalidRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type {
  ImportedKind,
  ImportRefusal,
} from "../../../domain/records/upgrade/discipline-exceptions/import-refusal.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
  mapFailureToText,
} from "../load-failures/failure-fields-table.ts";
import { mapFaultsToText } from "../records/record-fault-fields.ts";
import { VERSION_ONE_TEXT_FORM_REFUSALS } from "./version-one-field-refusal-fields.ts";

type RecordProblem = InvalidRecord["problem"];

const NEW_OR_EDITED_CHAIN = `a new or edited entry's whyChain follows the causal contract (docs/why-chain-contract.md in the ${TOOL_IDENTITY.packageName} package); a chain without rootCheck and readback is accepted only while --base-revision holds its entry unchanged`;

const IMPORT_REFUSAL_FIELDS: FailureFieldsTable<ImportRefusal> = {
  edited: () => ["the imported record was edited since the base revision"],
  "source-not-listing": ({ failure }) => [
    `the record is new since the base revision, and its ${EVIDENCE_FIELDS.provenance} source`,
    failure.source,
    "is not an entry at the base revision listing",
    failure.file,
    "under",
    failure.listing,
  ],
};

const IMPORT_WAYS_OUT: { readonly [Kind in ImportedKind]: string } = {
  "authorised-location": `give it a ${EVIDENCE_FIELDS.whyChain}`,
  "file-carve-out": `give it a ${EVIDENCE_FIELDS.whyChain}, or remove its ${EVIDENCE_FIELDS.provenance} to keep it as debt`,
};

const RECORD_PROBLEM_SENTENCES: FailureFieldsTable<RecordProblem> = {
  "clause-unparseable": ({ failure }) => [
    `${JSON.stringify(failure.clause)} ${VERSION_ONE_TEXT_FORM_REFUSALS["clause-address"]}`,
  ],
  "clause-not-selected": () => [],
  "clause-not-adopted": () => [],
  "clause-not-run": () => [],
  "file-not-repo-path": () => [],
  "why-chain-refused": ({ failure }) => [
    ...(failure.judged === "as-new-or-edited" ? [NEW_OR_EDITED_CHAIN] : []),
    mapFaultsToText({ faults: failure.faults, rootEvidence: "rootCheck" }),
  ],
  "evidence-refused": ({ failure }) => [
    failure.fields
      .map((field) => mapFieldRefusedToFields({ field, whole: "the record" }).join(" "))
      .join("; "),
  ],
  "import-unverified": ({ failure }) => [
    `${mapFailureToText({ table: IMPORT_REFUSAL_FIELDS, wording: { failure: failure.refusal } })}: ${IMPORT_WAYS_OUT[failure.imported]}`,
  ],
  "non-exemptible-clause": () => [],
  duplicate: () => [],
};

export const mapInvalidRecordToLine = (request: { readonly invalid: InvalidRecord }): string => {
  const { place, problem } = request.invalid;
  const sentences = mapFailureToFields({
    table: RECORD_PROBLEM_SENTENCES,
    wording: { failure: problem },
  });
  return `${place.file} entry ${place.index}: ${[problem.kind, ...sentences].join(". ")}`;
};
