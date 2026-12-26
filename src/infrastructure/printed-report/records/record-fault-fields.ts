import type { RecordFault } from "../../../domain/records/hone-records/hone-record.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToText,
} from "../load-failures/failure-fields-table.ts";
import { onOneLine } from "../printed-text.ts";

type EvidenceNamed = { readonly rootEvidence: "rootEvidence" | "rootCheck" };

const LOCATORS = "a path, record, measurement or link";

const mapWordsToList = (request: { readonly words: readonly string[] }): string =>
  `(${request.words.join(", ")})`;

const RECORD_FAULT_FIELDS: FailureFieldsTable<RecordFault, EvidenceNamed> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: "record" }),
  "whys-not-five": () => ["whyChain.whys", "must hold exactly 5 whys"],
  "question-missing": ({ failure }) => [
    `whyChain.whys.${failure.position}.why`,
    "is missing its question",
  ],
  "answer-missing": ({ failure }) => [
    `whyChain.whys.${failure.position}.because`,
    "carries no real answer: a placeholder is an absent answer",
  ],
  "evidence-missing": ({ failure }) => [
    `whyChain.whys.${failure.position}.evidence`,
    "carries no real evidence: cite a command, path, record id, PR, or named ruling",
  ],
  "evidence-unlocated": ({ failure }) => [
    `whyChain.whys.${failure.position}.evidence`,
    "cites nothing checkable: cite a path and the function, type or key it means, a record or PR number, a measurement or a link",
  ],
  "root-cause-missing": () => [
    "whyChain.rootCause",
    "is required: the fifth why names the cause, not another symptom",
  ],
  "root-cause-restates-the-exception": () => [
    "whyChain.rootCause",
    "restates the exception rather than naming its cause",
  ],
  "root-evidence-missing": ({ rootEvidence }) => [
    `whyChain.${rootEvidence}`,
    `is required beside readback: name what was run or read today that shows the root still holds, with ${LOCATORS}`,
  ],
  "root-evidence-unlocated": ({ rootEvidence }) => [
    `whyChain.${rootEvidence}`,
    `cites nothing checkable: name ${LOCATORS} you checked today`,
  ],
  "readback-missing": ({ rootEvidence }) => [
    "whyChain.readback",
    `is required beside ${rootEvidence}: read from the root back to the symptom with "therefore"`,
  ],
  "owner-missing": () => [
    "whyChain.owner",
    "is required: a record dir, a capture id, or the holder of the reserved authority",
  ],
  "symptom-unnamed": () => [
    "whyChain.whys.0.why",
    "names no symptom: ask why the exception's own subject happens, naming it",
  ],
  "answer-restated": ({ failure }) => [
    `whyChain.whys.${failure.position}.because`,
    "restates the symptom or an earlier answer: give the cause behind it, with at least a quarter of its words new to the chain",
  ],
  "cause-not-asked-about": ({ failure }) => [
    `whyChain.whys.${failure.position}.why`,
    "does not ask about the cause the answer before it gave: ask why that answer is true, naming its cause",
    mapWordsToList({ words: failure.cause }),
  ],
  "root-cause-unlinked": ({ failure }) => [
    "whyChain.rootCause",
    "does not name the cause the fifth answer gave: the root is the cause behind that answer",
    mapWordsToList({ words: failure.cause }),
  ],
  "readback-without-therefore": () => [
    "whyChain.readback",
    'must read from the root back to the symptom with "therefore"',
  ],
  "readback-root-unnamed": ({ failure }) => [
    "whyChain.readback",
    "must name the root it starts from",
    mapWordsToList({ words: failure.root }),
  ],
  "readback-symptom-unnamed": ({ failure }) => [
    "whyChain.readback",
    "must name the symptom the first why asks about",
    mapWordsToList({ words: failure.symptom }),
  ],
};

export const mapFaultsToText = (
  request: EvidenceNamed & { readonly faults: readonly RecordFault[] },
): string => {
  const { faults, rootEvidence } = request;
  const text = faults
    .map((failure) =>
      mapFailureToText({ table: RECORD_FAULT_FIELDS, wording: { failure, rootEvidence } }),
    )
    .join("; ");
  return onOneLine({ text });
};
