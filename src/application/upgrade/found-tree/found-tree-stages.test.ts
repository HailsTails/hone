import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading } from "../../../domain/records/hone-records/hone-record.ts";
import type { FoundTreeFailure } from "../../../domain/repository/found-tree-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { BaseReads } from "../../ports/base-reads.ts";
import type { RecordsReader } from "../../ports/records/records-reader.ts";
import type { RecordsFolderContent } from "../../ports/records/records-source-of.ts";
import type { FoundTreeRecordsSource } from "../../ports/records/records-source.ts";
import { createFoundTreeStages } from "./found-tree-stages.ts";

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

const READING: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

describe("createFoundTreeStages", () => {
  it("judges the working records against the records the found tree's version 1 entries become", () => {
    const source: FoundTreeRecordsSource = {
      read: vi.fn<FoundTreeRecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
      readAt: vi
        .fn<FoundTreeRecordsSource["readAt"]>()
        .mockReturnValue({ outcome: "ok", value: { documents: [], unmapped: [] } }),
    };
    const recordsReadingOf = vi
      .fn<RecordsReader["recordsReadingOf"]>()
      .mockReturnValue({ outcome: "ok", value: READING });
    const sourceFor = vi
      .fn<(request: { readonly content: RecordsFolderContent }) => FoundTreeRecordsSource>()
      .mockReturnValue(source);
    const stages = createFoundTreeStages({ sourceFor, recordsReader: { recordsReadingOf } });

    const records = stages.records({
      content: CONTENT,
      recordsAtBase: vi.fn<BaseReads["records"]>(),
    });

    expect({
      records,
      sourceFor: sourceFor.mock.calls,
      judged: recordsReadingOf.mock.calls,
    }).toEqual({
      records: { outcome: "ok", value: READING },
      sourceFor: [[{ content: CONTENT }]],
      judged: [
        [
          {
            documents: [],
            content: CONTENT,
            base: { measured: "yes", documents: [], unmapped: [] },
          },
        ],
      ],
    });
  });

  it("leaves the records at the base unmeasured, with the failure whole, when its entries cannot be read", () => {
    const unreadable: FoundTreeFailure = {
      kind: "found-tree-records-unreadable",
      failure: {
        kind: "file-unreadable",
        path: "discipline-exceptions.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    };
    const recordsReadingOf = vi
      .fn<RecordsReader["recordsReadingOf"]>()
      .mockReturnValue({ outcome: "ok", value: READING });
    const stages = createFoundTreeStages({
      sourceFor: () => ({
        read: vi.fn<FoundTreeRecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
        readAt: vi.fn<FoundTreeRecordsSource["readAt"]>().mockReturnValue({
          outcome: "failed",
          error: unreadable,
        }),
      }),
      recordsReader: { recordsReadingOf },
    });

    const records = stages.records({
      content: CONTENT,
      recordsAtBase: vi.fn<BaseReads["records"]>(),
    });

    expect({ records, judged: recordsReadingOf.mock.calls }).toEqual({
      records: { outcome: "ok", value: READING },
      judged: [
        [
          {
            documents: [],
            content: CONTENT,
            base: {
              measured: "no",
              base: {
                state: "found-tree-unreadable",
                failure: unreadable,
              },
            },
          },
        ],
      ],
    });
  });

  it("fails as a run fails when a working records file cannot be read", () => {
    const file = createRepoPath("hone-records/notes.md");
    assert(file.outcome === "ok");
    const stages = createFoundTreeStages({
      sourceFor: () => ({
        read: vi.fn<FoundTreeRecordsSource["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "not-a-records-file", file: file.value },
        }),
        readAt: vi.fn<FoundTreeRecordsSource["readAt"]>(),
      }),
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
    });

    const records = stages.records({
      content: CONTENT,
      recordsAtBase: vi.fn<BaseReads["records"]>(),
    });

    expect(records).toEqual({
      outcome: "failed",
      error: {
        context: "records",
        failure: {
          kind: "records-folder",
          failure: { kind: "not-a-records-file", file: "hone-records/notes.md" },
        },
      },
    });
  });

  it("finds nothing renamed in the tree the upgrade found", () => {
    const stages = createFoundTreeStages({
      sourceFor:
        vi.fn<(request: { readonly content: RecordsFolderContent }) => FoundTreeRecordsSource>(),
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
    });

    const renamed = stages.renamed({ renamedSinceBase: vi.fn<BaseReads["renamed"]>() });

    expect(renamed).toEqual({ measured: "yes", renamed: new Map() });
  });

  it("finds nothing touched in the tree the upgrade found when this run forfeits", () => {
    const stages = createFoundTreeStages({
      sourceFor:
        vi.fn<(request: { readonly content: RecordsFolderContent }) => FoundTreeRecordsSource>(),
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
    });

    const touched = stages.touched({
      scope: { forfeiture: "this-run", measuring: "always" },
      records: READING,
      renamed: { measured: "yes", renamed: new Map() },
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set() });
  });

  it("leaves forfeiture elsewhere when the settings put it elsewhere", () => {
    const stages = createFoundTreeStages({
      sourceFor:
        vi.fn<(request: { readonly content: RecordsFolderContent }) => FoundTreeRecordsSource>(),
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
    });

    const touched = stages.touched({
      scope: { forfeiture: "elsewhere" },
      records: READING,
      renamed: { measured: "yes", renamed: new Map() },
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
    });

    expect(touched).toEqual({ measured: "elsewhere" });
  });

  it("leaves the touched set unmeasured, with no base given, when the settings ask for no new findings", () => {
    const stages = createFoundTreeStages({
      sourceFor:
        vi.fn<(request: { readonly content: RecordsFolderContent }) => FoundTreeRecordsSource>(),
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
    });

    const touched = stages.touched({
      scope: { forfeiture: "no-new-findings" },
      records: READING,
      renamed: { measured: "yes", renamed: new Map() },
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
    });

    expect(touched).toEqual({ measured: "no", base: { state: "not-given" } });
  });
});
