import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { RefusedRecord } from "./hone-record.ts";
import { mapRefusedToHeldIn } from "./refused-in-file.ts";

describe("the refused records a records file may hold", () => {
  it("keeps those in the file and those misplaced elsewhere that belong in it", () => {
    const files = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        "hone-records/authorised-locations/loop-keyword.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [file, other] = files.value;
    const inFile: RefusedRecord = {
      place: { file, index: 2 },
      refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
    };
    const misplaced: RefusedRecord = {
      place: { file: other, index: 1 },
      refusals: [{ kind: "misplaced", belongsIn: file }],
    };
    const misplacedElsewhere: RefusedRecord = {
      place: { file: other, index: 3 },
      refusals: [{ kind: "misplaced", belongsIn: other }],
    };
    const unrelated: RefusedRecord = {
      place: { file: other, index: 4 },
      refusals: [{ kind: "no-check-named", symptom: "loop-keyword" }],
    };

    const held = mapRefusedToHeldIn({
      refused: [inFile, misplaced, misplacedElsewhere, unrelated],
      file,
    });

    expect(held).toEqual([inFile, misplaced]);
  });
});
