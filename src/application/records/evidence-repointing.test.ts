import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  SymptomAddress,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { createEvidenceRepointing } from "./evidence-repointing.ts";

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const FILE = "hone-records/authorised-locations/claimed-type.json";

const WEBHOOK = "src/adapters/webhook.ts";

const createDocument = (request: {
  readonly file: RepoPath;
  readonly records: readonly string[];
}): RecordsDocument => ({
  file: request.file,
  document: { version: 2, records: request.records },
});

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const WHY_CHAIN: WhyChain = {
  whys: [
    { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
    { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
    { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
    { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
    { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
  ],
  rootCause: "The root.",
  rootEvidence: "`git grep root` shows src/root.ts:9",
  readback: "The root, therefore five.",
  owner: "capture 01a0b421",
};

const createHeld = (file: RepoPath): AuthorisedLocation => ({
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
  file,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "the-catalogue",
      case: { ruleSet: "hone", name: "gives-a-value-its-type" },
      owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
    },
    whyChain: WHY_CHAIN,
  },
});

const createRepointed = (held: AuthorisedLocation): AuthorisedLocation => ({
  ...held,
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "the-catalogue",
      case: { ruleSet: "hone", name: "gives-a-value-its-type" },
      owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
    },
    whyChain: { ...WHY_CHAIN, rootEvidence: "`git grep root` shows src/root.ts:12" },
  },
});

const createRequest = (file: RepoPath): AuthoriseRequest => ({
  answers: CLAIMED_TYPE,
  file,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: WHY_CHAIN.whys,
  rootCause: WHY_CHAIN.rootCause,
  rootEvidence: "`git grep root` shows src/root.ts:12",
  readback: WHY_CHAIN.readback,
  owner: WHY_CHAIN.owner,
});

const createHeldAndDuplicated = (request: {
  readonly file: RepoPath;
  readonly webhook: RepoPath;
}): RecordsReading => ({
  records: [{ place: { file: request.file, index: 0 }, record: createHeld(request.webhook) }],
  refused: [
    {
      place: { file: request.file, index: 1 },
      refusals: [{ kind: "duplicate", of: { file: request.file, index: 0 } }],
    },
  ],
  notes: [],
  base: { measured: "no", base: { state: "not-given" } },
});

const createEditor = (
  file: RepoPath,
): Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition" | "replaceRecord"> => ({
  documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
    outcome: "ok",
    value: [createDocument({ file, records: ["held", "added"] })],
  }),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue({ file, index: 1 }),
  replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>().mockReturnValue({
    outcome: "ok",
    value: [createDocument({ file, records: ["replaced"] })],
  }),
});

describe("hone authorise --repoint over a held location", () => {
  it("replaces the held location in place when only its evidence differs", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [
              {
                place: { file: file.value, index: 0 },
                record: createRepointed(createHeld(webhook.value)),
              },
            ],
            refused: [],
          },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: {
          write: [{ file: FILE, document: { version: 2, records: ["replaced"] } }],
          remove: [],
        },
        place: { file: file.value, index: 0 },
      },
    });
  });

  it("hands the editor the held place and the entry with the repointed evidence", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [
              {
                place: { file: file.value, index: 0 },
                record: createRepointed(createHeld(webhook.value)),
              },
            ],
            refused: [],
          },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(recordsEditor.replaceRecord).toHaveBeenCalledWith({
      documents: [heldDocument],
      replacement: {
        place: { file: file.value, index: 0 },
        entry: {
          answers: "claimed-type",
          file: "src/adapters/webhook.ts",
          case: "gives-a-value-its-type",
          owes: "declared-not-asserted",
          whyChain: {
            whys: WHY_CHAIN.whys,
            rootCause: "The root.",
            rootEvidence: "`git grep root` shows src/root.ts:12",
            readback: "The root, therefore five.",
            owner: "capture 01a0b421",
          },
        },
      },
    });
  });

  it("refuses, naming each field, when a field other than evidence differs", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [
              {
                place: { file: file.value, index: 0 },
                record: {
                  ...createHeld(webhook.value),
                  holding: {
                    binding: {},
                    held: "stated",
                    owing: {
                      matches: "the-catalogue",
                      case: { ruleSet: "hone", name: "gives-a-value-its-type" },
                      owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
                    },
                    whyChain: { ...WHY_CHAIN, owner: "capture 02b0c532" },
                  },
                },
              },
            ],
            refused: [],
          },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: { ...request, rootEvidence: WHY_CHAIN.rootEvidence, owner: "capture 02b0c532" },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "not-repointable", differing: [["whyChain", "owner"]] },
    });
  });

  it("says the location is already held when nothing differs, evidence included", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({ outcome: "ok", value: { ...heldAndDuplicated, refused: [] } }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: { ...request, rootEvidence: WHY_CHAIN.rootEvidence },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "already-held", heldIn: file.value },
    });
  });

  it("says the location is not held, replacing nothing, when no held record shares its identity", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValue({ outcome: "ok", value: { ...heldAndDuplicated, refused: [] } }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
    expect(recordsEditor.replaceRecord).not.toHaveBeenCalled();
  });

  it("refuses with the reading's refusals of the given record, replacing nothing", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...heldAndDuplicated,
          refused: [
            {
              place: { file: file.value, index: 1 },
              refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
            },
          ],
        },
      }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
      },
    });
    expect(recordsEditor.replaceRecord).not.toHaveBeenCalled();
  });

  it("refuses with the reading's refusals of the replaced record", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [],
            refused: [
              {
                place: { file: file.value, index: 0 },
                refusals: [
                  { kind: "form-refused", issues: [{ path: ["whyChain"], message: "too short" }] },
                ],
              },
            ],
          },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "form-refused", issues: [{ path: ["whyChain"], message: "too short" }] },
        ],
      },
    });
  });

  it("says the location is not held when the replaced record reads as no location", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({ file: file.value, webhook: webhook.value });
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const request = createRequest(webhook.value);
    const recordsEditor = createEditor(file.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...heldAndDuplicated, records: [], refused: [] },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
  });
});
