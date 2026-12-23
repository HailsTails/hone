import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createDisciplineId } from "../../../domain/rule-set/create-discipline-id.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readHeldDiscipline } from "./held-discipline.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const INSTALL_ROOT = "/install";

const TEAM_ROOT = "/repo/team-rules";

const TM_1_PATH = "/repo/team-rules/rules/TM-1/discipline.json";

const createFileText = (request: {
  readonly exists: FileTextPort["exists"];
  readonly read: FileTextPort["read"];
}): FileTextPort => ({
  exists: request.exists,
  read: request.read,
  write: vi.fn<FileTextPort["write"]>(),
});

describe("readHeldDiscipline", () => {
  it("reads a team rule set's discipline from its own discipline file", () => {
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");
    const roots = everyOk({
      entries: [INSTALL_ROOT, TEAM_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, teamRoot] = roots.value;
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
      outcome: "ok",
      value:
        '{ "version": 1, "id": "TM-1", "clauses": [{ "kind": "judgement", "id": "naming", "summary": "names say what they hold", "enforcedBy": "review" }] }',
    });

    const heldDiscipline = readHeldDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      ruleSetRoot: teamRoot,
      installRoot,
      discipline: tm1.value,
    });

    expect(heldDiscipline).toEqual({
      outcome: "ok",
      value: {
        held: "present",
        file: {
          version: 1,
          id: "TM-1",
          clauses: [{ kind: "judgement", id: "naming", enforcedBy: "review" }],
        },
      },
    });
    expect(read.mock.calls).toEqual([[{ path: TM_1_PATH }]]);
  });

  it("holds nothing, reading nothing, when a team rule set has no file for the discipline", () => {
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");
    const roots = everyOk({
      entries: [INSTALL_ROOT, TEAM_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, teamRoot] = roots.value;
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent");
    const read = vi.fn<FileTextPort["read"]>();

    const heldDiscipline = readHeldDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      ruleSetRoot: teamRoot,
      installRoot,
      discipline: tm1.value,
    });

    expect(heldDiscipline).toEqual({
      outcome: "ok",
      value: { held: "absent" },
    });
    expect(exists.mock.calls).toEqual([[{ path: TM_1_PATH }]]);
    expect(read).not.toHaveBeenCalled();
  });

  it("carries a team discipline file's refusal", () => {
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");
    const roots = everyOk({
      entries: [INSTALL_ROOT, TEAM_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, teamRoot] = roots.value;
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "{ version" });

    const heldDiscipline = readHeldDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      ruleSetRoot: teamRoot,
      installRoot,
      discipline: tm1.value,
    });

    expect(heldDiscipline).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: TM_1_PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("reads the install's discipline from its names map rather than a discipline file, carrying the map's failure", () => {
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });

    const heldDiscipline = readHeldDiscipline({
      fileText: createFileText({ exists, read }),
      path: PATH,
      ruleSetRoot: installRoot.value,
      installRoot: installRoot.value,
      discipline: cd14.value,
    });

    expect(heldDiscipline).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });
    expect(exists).not.toHaveBeenCalled();
  });
});
