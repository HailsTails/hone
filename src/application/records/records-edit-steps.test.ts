import { assert, describe, expect, it, vi } from "vitest";

import type { RecordsDocument } from "../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createRecordsEdit, type RecordsEditStep } from "./records-edit-steps.ts";

const CLOCK_FILE = "hone-records/debt/date-used-directly.json";
const CAST_FILE = "hone-records/debt/claimed-type.json";

describe("createRecordsEdit", () => {
  it("makes no edit when given no steps", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };

    const edit = createRecordsEdit({ documents: [clock], steps: [] });

    expect(edit).toEqual({ outcome: "ok", value: { write: [], remove: [] } });
  });

  it("hands each step the documents as the steps before it left them", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const castFile = createRepoPath(CAST_FILE);
    assert(castFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };
    const cast: RecordsDocument = { file: castFile.value, document: { version: 2, records: [] } };
    const recounted: RecordsDocument = {
      file: clockFile.value,
      document: { version: 2, records: [{ findings: 1 }] },
    };
    const recount = vi
      .fn<RecordsEditStep>()
      .mockReturnValue({ outcome: "ok", value: { write: [recounted], remove: [] } });
    const add = vi
      .fn<RecordsEditStep>()
      .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } });

    createRecordsEdit({ documents: [clock, cast], steps: [recount, add] });

    expect({ recount: recount.mock.calls, add: add.mock.calls }).toEqual({
      recount: [[{ documents: [clock, cast] }]],
      add: [[{ documents: [recounted, cast] }]],
    });
  });

  it("writes a file edited by two steps once, with the last step's text", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };
    const recounted: RecordsDocument = {
      file: clockFile.value,
      document: { version: 2, records: [{ findings: 1 }] },
    };
    const added: RecordsDocument = {
      file: clockFile.value,
      document: { version: 2, records: [{ findings: 1 }, { findings: 2 }] },
    };
    const recount: RecordsEditStep = () => ({
      outcome: "ok",
      value: { write: [recounted], remove: [] },
    });
    const add: RecordsEditStep = () => ({ outcome: "ok", value: { write: [added], remove: [] } });

    const edit = createRecordsEdit({ documents: [clock], steps: [recount, add] });

    expect(edit).toEqual({ outcome: "ok", value: { write: [added], remove: [] } });
  });

  it("keeps one step's write beside another step's removal of a different file", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const castFile = createRepoPath(CAST_FILE);
    assert(castFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };
    const cast: RecordsDocument = { file: castFile.value, document: { version: 2, records: [] } };
    const recounted: RecordsDocument = {
      file: castFile.value,
      document: { version: 2, records: [{ findings: 1 }] },
    };
    const recount: RecordsEditStep = () => ({
      outcome: "ok",
      value: { write: [recounted], remove: [] },
    });
    const remove: RecordsEditStep = () => ({
      outcome: "ok",
      value: { write: [], remove: [clockFile.value] },
    });

    const edit = createRecordsEdit({ documents: [clock, cast], steps: [recount, remove] });

    expect(edit).toEqual({
      outcome: "ok",
      value: { write: [recounted], remove: [clockFile.value] },
    });
  });

  it("does not write a file a later step removes, and hands no later step the removed file", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };
    const recounted: RecordsDocument = {
      file: clockFile.value,
      document: { version: 2, records: [{ findings: 1 }] },
    };
    const recount: RecordsEditStep = () => ({
      outcome: "ok",
      value: { write: [recounted], remove: [] },
    });
    const remove: RecordsEditStep = () => ({
      outcome: "ok",
      value: { write: [], remove: [clockFile.value] },
    });
    const last = vi
      .fn<RecordsEditStep>()
      .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } });

    const edit = createRecordsEdit({ documents: [clock], steps: [recount, remove, last] });

    expect({ edit, last: last.mock.calls }).toEqual({
      edit: { outcome: "ok", value: { write: [], remove: [clockFile.value] } },
      last: [[{ documents: [] }]],
    });
  });

  it("writes rather than removes a file a later step writes again", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };
    const added: RecordsDocument = {
      file: clockFile.value,
      document: { version: 2, records: [{ findings: 2 }] },
    };
    const remove: RecordsEditStep = () => ({
      outcome: "ok",
      value: { write: [], remove: [clockFile.value] },
    });
    const add: RecordsEditStep = () => ({ outcome: "ok", value: { write: [added], remove: [] } });

    const edit = createRecordsEdit({ documents: [clock], steps: [remove, add] });

    expect(edit).toEqual({ outcome: "ok", value: { write: [added], remove: [] } });
  });

  it("stops at a refused step, running no later step and giving its refusal", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");

    const clock: RecordsDocument = { file: clockFile.value, document: { version: 2, records: [] } };
    const refuse: RecordsEditStep = () => ({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: clockFile.value }],
      },
    });
    const add = vi
      .fn<RecordsEditStep>()
      .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } });

    const edit = createRecordsEdit({ documents: [clock], steps: [refuse, add] });

    expect({ edit, add: add.mock.calls }).toEqual({
      edit: {
        outcome: "failed",
        error: {
          kind: "records-documents",
          refusals: [{ kind: "not-a-records-file", file: clockFile.value }],
        },
      },
      add: [],
    });
  });
});
