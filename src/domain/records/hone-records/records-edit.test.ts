import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../repository/repo-paths.ts";
import {
  mapAdditionsToDocuments,
  mapAdditionToPlace,
  mapEvidenceToDocuments,
  mapRecountsToDocuments,
  mapRemovalsToEdit,
  mapRepointingsToDocuments,
} from "./records-edit.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const OTHER_FILE = "hone-records/debt/date-used-directly.json";

describe("mapAdditionsToDocuments", () => {
  it("appends each addition after the entries its file holds, one document per file in the order first added to", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile, aFile } = paths;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
    ] as const;
    const first = {
      kind: "debt",
      answers: "date-used-directly",
      file: aFile,
      findings: 1,
    } as const;
    const second = { kind: "debt", answers: "claimed-type", file: aFile, findings: 2 } as const;
    const third = {
      kind: "debt",
      answers: "date-used-directly",
      file: aFile,
      findings: 3,
    } as const;

    const added = mapAdditionsToDocuments({
      documents,
      additions: [
        { file: otherFile, record: first },
        { file: debtFile, record: second },
        { file: otherFile, record: third },
      ],
    });

    expect(added).toEqual([
      {
        file: otherFile,
        entries: [
          { kind: "added", record: first },
          { kind: "added", record: third },
        ],
      },
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
          { kind: "added", record: second },
        ],
      },
    ]);
  });
});

describe("mapAdditionToPlace", () => {
  it("is the place after the entries the addition's file holds", () => {
    const paths = { debtFile: DEBT_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const documents = [
      {
        file: paths.debtFile,
        entries: [
          { kind: "read", place: { file: paths.debtFile, index: 0 } },
          { kind: "read", place: { file: paths.debtFile, index: 1 } },
        ],
      },
    ] as const;
    const record = {
      kind: "debt",
      answers: "claimed-type",
      file: paths.aFile,
      findings: 1,
    } as const;

    const place = mapAdditionToPlace({ documents, addition: { file: paths.debtFile, record } });

    expect(place).toEqual({ file: paths.debtFile, index: 2 });
  });

  it("is the first place of a file no document holds", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const documents = [
      {
        file: paths.debtFile,
        entries: [{ kind: "read", place: { file: paths.debtFile, index: 0 } }],
      },
    ] as const;
    const record = {
      kind: "debt",
      answers: "claimed-type",
      file: paths.aFile,
      findings: 1,
    } as const;

    const place = mapAdditionToPlace({ documents, addition: { file: paths.otherFile, record } });

    expect(place).toEqual({ file: paths.otherFile, index: 0 });
  });
});

describe("mapRepointingsToDocuments", () => {
  it("gives the read entry at each place its new file, changing no other entry", () => {
    const paths = { debtFile: DEBT_FILE, movedFile: "src/moved/b.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, movedFile } = paths;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
    ] as const;

    const repointed = mapRepointingsToDocuments({
      documents,
      repointings: [{ place: { file: debtFile, index: 1 }, file: movedFile }],
    });

    expect(repointed).toEqual([
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 }, file: movedFile },
        ],
      },
    ]);
  });
});

describe("mapRecountsToDocuments", () => {
  it("uses the first count at each place and writes files in first request order", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const documents = [
      { file: otherFile, entries: [{ kind: "read", place: { file: otherFile, index: 0 } }] },
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
    ] as const;

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [
        { place: { file: debtFile, index: 0 }, findings: 4 },
        { place: { file: otherFile, index: 0 }, findings: 2 },
        { place: { file: debtFile, index: 0 }, findings: 9 },
      ],
    });

    expect(recounted).toEqual([
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 }, findings: 4 },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
      {
        file: otherFile,
        entries: [{ kind: "read", place: { file: otherFile, index: 0 }, findings: 2 }],
      },
    ]);
  });

  it("leaves an added entry as it is, even after the entries read at the same index", () => {
    const paths = { debtFile: DEBT_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, aFile } = paths;
    const record = { kind: "debt", answers: "claimed-type", file: aFile, findings: 1 } as const;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "added", record },
          { kind: "read", place: { file: debtFile, index: 0 } },
        ],
      },
    ] as const;

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [{ place: { file: debtFile, index: 0 }, findings: 3 }],
    });

    expect(recounted).toEqual([
      {
        file: debtFile,
        entries: [
          { kind: "added", record },
          { kind: "read", place: { file: debtFile, index: 0 }, findings: 3 },
        ],
      },
    ]);
  });
});

describe("mapEvidenceToDocuments", () => {
  it("gives the read entry at the place the evidence given", () => {
    const paths = { locationFile: "hone-records/authorised-locations/claimed-type.json" };
    assert(areRepoPaths(paths));
    const { locationFile } = paths;
    const documents = [
      {
        file: locationFile,
        entries: [
          { kind: "read", place: { file: locationFile, index: 0 } },
          { kind: "read", place: { file: locationFile, index: 1 } },
        ],
      },
    ] as const;
    const evidence = { whys: [{ evidence: "src/a.ts:9" }], rootEvidence: "openapi.yaml:2" };

    const replaced = mapEvidenceToDocuments({
      documents,
      replacement: { place: { file: locationFile, index: 1 }, evidence },
    });

    expect(replaced).toEqual([
      {
        file: locationFile,
        entries: [
          { kind: "read", place: { file: locationFile, index: 0 } },
          { kind: "read", place: { file: locationFile, index: 1 }, evidence },
        ],
      },
    ]);
  });
});

describe("mapRemovalsToEdit", () => {
  it("writes each document without the entries read at the places, keeping added entries", () => {
    const paths = { debtFile: DEBT_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, aFile } = paths;
    const record = { kind: "debt", answers: "claimed-type", file: aFile, findings: 1 } as const;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
          { kind: "read", place: { file: debtFile, index: 2 } },
          { kind: "added", record },
        ],
      },
    ] as const;

    const edit = mapRemovalsToEdit({
      documents,
      places: [
        { file: debtFile, index: 0 },
        { file: debtFile, index: 2 },
      ],
    });

    expect(edit).toEqual({
      write: [
        {
          file: debtFile,
          entries: [
            { kind: "read", place: { file: debtFile, index: 1 } },
            { kind: "added", record },
          ],
        },
      ],
      remove: [],
      removed: [
        { file: debtFile, index: 0 },
        { file: debtFile, index: 2 },
      ],
    });
  });

  it("removes a file whose every entry is removed, and leaves a document it removes nothing from", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
      { file: otherFile, entries: [{ kind: "read", place: { file: otherFile, index: 0 } }] },
    ] as const;

    const edit = mapRemovalsToEdit({
      documents,
      places: [
        { file: debtFile, index: 1 },
        { file: debtFile, index: 0 },
      ],
    });

    expect(edit).toEqual({
      write: [],
      remove: [debtFile],
      removed: [
        { file: debtFile, index: 1 },
        { file: debtFile, index: 0 },
      ],
    });
  });
});

describe("one edit after another", () => {
  it("keeps an earlier repointing when the same entry is recounted", () => {
    const paths = { debtFile: DEBT_FILE, movedFile: "src/moved.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, movedFile } = paths;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 }, file: movedFile },
        ],
      },
    ] as const;

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [{ place: { file: debtFile, index: 1 }, findings: 3 }],
    });

    expect(recounted).toEqual([
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 }, file: movedFile, findings: 3 },
        ],
      },
    ]);
  });

  it("repoints every entry it is handed, in each file", () => {
    const paths = {
      debtFile: DEBT_FILE,
      otherFile: OTHER_FILE,
      aFile: "src/a-moved.ts",
      bFile: "src/b-moved.ts",
    };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile, aFile, bFile } = paths;
    const documents = [
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
      { file: otherFile, entries: [{ kind: "read", place: { file: otherFile, index: 0 } }] },
    ] as const;

    const repointed = mapRepointingsToDocuments({
      documents,
      repointings: [
        { place: { file: debtFile, index: 1 }, file: aFile },
        { place: { file: otherFile, index: 0 }, file: bFile },
      ],
    });

    expect(repointed).toEqual([
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 }, file: aFile },
        ],
      },
      {
        file: otherFile,
        entries: [{ kind: "read", place: { file: otherFile, index: 0 }, file: bFile }],
      },
    ]);
  });

  it("writes each document it removes from and removes each file it empties", () => {
    const paths = {
      first: "hone-records/debt/a.json",
      second: "hone-records/debt/b.json",
      third: "hone-records/debt/c.json",
      fourth: "hone-records/debt/d.json",
    };
    assert(areRepoPaths(paths));
    const { first, second, third, fourth } = paths;
    const documents = [
      {
        file: first,
        entries: [
          { kind: "read", place: { file: first, index: 0 } },
          { kind: "read", place: { file: first, index: 1 } },
        ],
      },
      {
        file: second,
        entries: [
          { kind: "read", place: { file: second, index: 0 } },
          { kind: "read", place: { file: second, index: 1 } },
        ],
      },
      { file: third, entries: [{ kind: "read", place: { file: third, index: 0 } }] },
      { file: fourth, entries: [{ kind: "read", place: { file: fourth, index: 0 } }] },
    ] as const;

    const edit = mapRemovalsToEdit({
      documents,
      places: [
        { file: first, index: 0 },
        { file: second, index: 1 },
        { file: third, index: 0 },
        { file: fourth, index: 0 },
      ],
    });

    expect(edit).toEqual({
      write: [
        { file: first, entries: [{ kind: "read", place: { file: first, index: 1 } }] },
        { file: second, entries: [{ kind: "read", place: { file: second, index: 0 } }] },
      ],
      remove: [third, fourth],
      removed: [
        { file: first, index: 0 },
        { file: second, index: 1 },
        { file: third, index: 0 },
        { file: fourth, index: 0 },
      ],
    });
  });
});
