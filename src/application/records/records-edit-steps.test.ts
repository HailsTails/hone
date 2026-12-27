import { assert, describe, expect, it, vi } from "vitest";

import type { RecordsDocument } from "../../domain/records/hone-records/records-edit.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createRecordsEdit, type RecordsEditStep } from "./records-edit-steps.ts";

const CLOCK_FILE = "hone-records/debt/date-used-directly.json";
const CAST_FILE = "hone-records/debt/claimed-type.json";

describe("createRecordsEdit", () => {
  it("makes no edit when given no steps", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [],
    };

    const edit = createRecordsEdit({ documents: [clock], steps: [] });

    expect(edit).toEqual({ write: [], remove: [], removed: [] });
  });

  it("hands each step the documents as the steps before it left them", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const castFile = createRepoPath(CAST_FILE);
    assert(castFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [],
    };
    const cast: RecordsDocument = {
      file: castFile.value,
      entries: [],
    };
    const recounted: RecordsDocument = {
      file: clockFile.value,
      entries: [{ kind: "read", place: { file: clockFile.value, index: 0 }, findings: 1 }],
    };
    const recount = vi
      .fn<RecordsEditStep>()
      .mockReturnValue({ write: [recounted], remove: [], removed: [] });
    const add = vi.fn<RecordsEditStep>().mockReturnValue({ write: [], remove: [], removed: [] });

    createRecordsEdit({ documents: [clock, cast], steps: [recount, add] });

    expect({ recount: recount.mock.calls, add: add.mock.calls }).toEqual({
      recount: [[{ documents: [clock, cast] }]],
      add: [[{ documents: [recounted, cast] }]],
    });
  });

  it("writes a file edited by two steps once, with the last step's text", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [],
    };
    const recounted: RecordsDocument = {
      file: clockFile.value,
      entries: [{ kind: "read", place: { file: clockFile.value, index: 0 }, findings: 1 }],
    };
    const added: RecordsDocument = {
      file: clockFile.value,
      entries: [
        { kind: "read", place: { file: clockFile.value, index: 0 }, findings: 1 },
        { kind: "read", place: { file: clockFile.value, index: 1 }, findings: 2 },
      ],
    };
    const recount: RecordsEditStep = () => ({ write: [recounted], remove: [], removed: [] });
    const add: RecordsEditStep = () => ({ write: [added], remove: [], removed: [] });

    const edit = createRecordsEdit({ documents: [clock], steps: [recount, add] });

    expect(edit).toEqual({ write: [added], remove: [], removed: [] });
  });

  it("keeps one step's write beside another step's removal of a different file", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const castFile = createRepoPath(CAST_FILE);
    assert(castFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [],
    };
    const cast: RecordsDocument = {
      file: castFile.value,
      entries: [],
    };
    const recounted: RecordsDocument = {
      file: castFile.value,
      entries: [{ kind: "read", place: { file: castFile.value, index: 0 }, findings: 1 }],
    };
    const recount: RecordsEditStep = () => ({ write: [recounted], remove: [], removed: [] });
    const remove: RecordsEditStep = () => ({ write: [], remove: [clockFile.value], removed: [] });

    const edit = createRecordsEdit({ documents: [clock, cast], steps: [recount, remove] });

    expect(edit).toEqual({ write: [recounted], remove: [CLOCK_FILE], removed: [] });
  });

  it("names the places each step removed a record from, in the steps' order", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const castFile = createRepoPath(CAST_FILE);
    assert(castFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [{ kind: "read", place: { file: clockFile.value, index: 0 } }],
    };
    const cast: RecordsDocument = {
      file: castFile.value,
      entries: [{ kind: "read", place: { file: castFile.value, index: 0 } }],
    };
    const clockPlace = { file: clockFile.value, index: 0 };
    const castPlace = { file: castFile.value, index: 0 };
    const removeClock: RecordsEditStep = () => ({
      write: [],
      remove: [clockFile.value],
      removed: [clockPlace],
    });
    const removeCast: RecordsEditStep = () => ({
      write: [],
      remove: [castFile.value],
      removed: [castPlace],
    });

    const edit = createRecordsEdit({ documents: [clock, cast], steps: [removeClock, removeCast] });

    expect(edit).toEqual({
      write: [],
      remove: [CLOCK_FILE, CAST_FILE],
      removed: [
        { file: CLOCK_FILE, index: 0 },
        { file: CAST_FILE, index: 0 },
      ],
    });
  });

  it("does not write a file a later step removes, and hands no later step the removed file", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [],
    };
    const recounted: RecordsDocument = {
      file: clockFile.value,
      entries: [{ kind: "read", place: { file: clockFile.value, index: 0 }, findings: 1 }],
    };
    const recount: RecordsEditStep = () => ({ write: [recounted], remove: [], removed: [] });
    const remove: RecordsEditStep = () => ({ write: [], remove: [clockFile.value], removed: [] });
    const last = vi.fn<RecordsEditStep>().mockReturnValue({ write: [], remove: [], removed: [] });

    const edit = createRecordsEdit({ documents: [clock], steps: [recount, remove, last] });

    expect({ edit, last: last.mock.calls }).toEqual({
      edit: { write: [], remove: [CLOCK_FILE], removed: [] },
      last: [[{ documents: [] }]],
    });
  });

  it("writes rather than removes a file a later step writes again", () => {
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const clock: RecordsDocument = {
      file: clockFile.value,
      entries: [],
    };
    const added: RecordsDocument = {
      file: clockFile.value,
      entries: [{ kind: "read", place: { file: clockFile.value, index: 0 }, findings: 2 }],
    };
    const remove: RecordsEditStep = () => ({ write: [], remove: [clockFile.value], removed: [] });
    const add: RecordsEditStep = () => ({ write: [added], remove: [], removed: [] });

    const edit = createRecordsEdit({ documents: [clock], steps: [remove, add] });

    expect(edit).toEqual({ write: [added], remove: [], removed: [] });
  });
});
