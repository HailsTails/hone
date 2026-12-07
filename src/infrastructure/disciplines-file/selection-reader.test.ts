import { assert, describe, expect, it } from "vitest";

import { createDefaultFileTextPort } from "../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../node/path-port.ts";
import { readSelectionFile } from "./selection-reader.ts";

const FILE_TEXT = createDefaultFileTextPort({});

const PATH = createDefaultPathPort({});

const TEAM_RULE_SET = [import.meta.dirname, "..", "content-files", "rule-sets", "team-rule-set"];

describe("readSelectionFile", () => {
  it("reads and parses the disciplines.json on disk into the selection file", () => {
    const root = PATH.resolve({ path: PATH.join({ segments: [...TEAM_RULE_SET, "repo"] }) });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });

    const reading = readSelectionFile({ fileText: FILE_TEXT, path });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        ruleSets: [["team", { location: "folder", path: "team-rules" }]],
        clauses: [
          [
            { ruleSet: { name: "team" }, discipline: "TM-1", clause: "no-tmp-files" },
            { state: "run", mechanism: "walker" },
          ],
        ],
        exclude: ["vendor"],
      },
    });
  });

  it("is file-unreadable, naming the file, when no disciplines.json is on disk", () => {
    const root = PATH.resolve({ path: PATH.join({ segments: [...TEAM_RULE_SET, "install"] }) });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });

    const reading = readSelectionFile({ fileText: FILE_TEXT, path });

    expect(reading).toMatchObject({ outcome: "failed", error: { kind: "file-unreadable", path } });
  });
});
