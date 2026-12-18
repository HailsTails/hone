import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../node/path-port.ts";
import { readSelectionFile } from "./selection-reader.ts";

const PATH = createDefaultPathPort({});

const DISCIPLINES_TEXT =
  '{\n  "version": 1,\n  "ruleSets": { "team": "team-rules" },\n  "clauses": { "team/TM-1#no-tmp-files": "audit" },\n  "exclude": ["vendor"]\n}\n';

describe("readSelectionFile", () => {
  it("reads and parses the disciplines.json text into the selection file", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const fileText: FileTextPort = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: DISCIPLINES_TEXT }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const reading = readSelectionFile({ fileText, path });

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

  it("is file-unreadable, naming the file, when no disciplines.json can be read", () => {
    const root = PATH.resolve({ path: "/repository" });
    assert(root.outcome === "ok");
    const path = PATH.join({ segments: [root.value, "disciplines.json"] });
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path, detail: "ENOENT: no such file or directory" },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const reading = readSelectionFile({ fileText, path });

    expect(reading).toMatchObject({ outcome: "failed", error: { kind: "file-unreadable", path } });
  });
});
