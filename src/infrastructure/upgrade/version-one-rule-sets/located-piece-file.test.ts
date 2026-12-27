import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readLocatedPieceFile } from "./located-piece-file.ts";

const INSTALLED_CLAUSES_TEXT =
  '{"version":1,"clauses":[{"clause":"CD-17#clock-sources","sight":{"kind":"one-symptom","symptom":"date-used-directly"},"checks":["date-used-directly#clock-sources"],"anchor":{"kind":"file"}}],"recordKinds":{}}';

const CLOCK_SOURCES_PIECE_TEXT =
  '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"clock-sources.ts"},"editions":["1","2"]}';

describe("readLocatedPieceFile", () => {
  it.each([
    {
      name: "no check settings",
      installedClauses: INSTALLED_CLAUSES_TEXT,
      piece: CLOCK_SOURCES_PIECE_TEXT,
      clauseSettings: {},
    },
    {
      name: "check settings as its piece wrote them",
      installedClauses: INSTALLED_CLAUSES_TEXT,
      piece:
        '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"clock-sources.ts"},"checkSettings":{"paths":{"kind":"pattern-list","default":["a/b"]}},"editions":["1","2"]}',
      clauseSettings: { paths: { kind: "pattern-list", default: ["a/b"] } },
    },
  ])(
    "attaches the named implementation root and $name to a legacy installed clause",
    ({ installedClauses, piece, clauseSettings }) => {
      const cd17 = createDisciplineId("CD-17");
      assert(cd17.outcome === "ok");
      const clockSources = createClauseId("clock-sources");
      assert(clockSources.outcome === "ok");
      const installRoot = createAbsoluteRoot("/install");
      assert(installRoot.outcome === "ok");
      const path = createPathPort({ flavour: "posix", workingDirectory: () => installRoot.value });
      const fileText: FileTextPort = {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: installedClauses })
          .mockReturnValueOnce({ outcome: "ok", value: piece }),
        write: vi.fn<FileTextPort["write"]>(),
      };

      const locatedPieceFile = readLocatedPieceFile({
        installRoot: installRoot.value,
        ruleSetRoot: installRoot.value,
        path,
        fileText,
        mechanism: "walker",
        discipline: {
          version: 1,
          id: cd17.value,
          clauses: [
            {
              kind: "mechanical",
              id: clockSources.value,
              mechanisms: ["walker"],
              anchor: { kind: "file" },
              exceptions: "allowed",
              cases: { flag: [], allow: [] },
            },
          ],
        },
      });

      expect(locatedPieceFile).toEqual({
        outcome: "ok",
        value: {
          version: 1,
          discipline: "CD-17",
          mechanism: "walker",
          clauses: [
            {
              clause: "clock-sources",
              pieceRoot:
                "/install/src/infrastructure/engines/walker/date-used-directly/clock-sources",
              settings: { module: "clock-sources.ts" },
              editions: { declared: ["1", "2"], default: "1", latest: "2" },
              clauseSettings,
            },
          ],
        },
      });
    },
  );

  it.each([
    {
      name: "the version 1 namespace of a check version 1 ran on ESLint",
      installedClauses:
        '{"version":1,"clauses":[{"clause":"CD-40#parameter-count","sight":{"kind":"one-symptom","symptom":"positional-parameters"},"checks":["positional-parameters#parameter-count"],"anchor":{"kind":"file"}}],"recordKinds":{}}',
      authoredCheck: "positional-parameters#parameter-count",
      pieceRoot: "/install/src/infrastructure/engines/eslint/positional-parameters/parameter-count",
      pluginNamespace: "hone-cd40",
    },
    {
      name: "the piece's own namespace for a check version 1 never ran on ESLint",
      installedClauses:
        '{"version":1,"clauses":[{"clause":"CD-40#parameter-count","sight":{"kind":"one-symptom","symptom":"wide-input"},"checks":["wide-input#unread-parameter"],"anchor":{"kind":"file"}}],"recordKinds":{}}',
      authoredCheck: "wide-input#unread-parameter",
      pieceRoot: "/install/src/infrastructure/engines/eslint/wide-input/unread-parameter",
      pluginNamespace: "hone-of-today",
    },
  ])("gives an ESLint clause its check and $name", (row) => {
    const cd40 = createDisciplineId("CD-40");
    assert(cd40.outcome === "ok");
    const parameterCount = createClauseId("parameter-count");
    assert(parameterCount.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const piece =
      '{"version":2,"anchor":{"kind":"file"},"settings":{"pluginNamespace":"hone-of-today","reuses":"eslint","rule":"max-params"}}';

    const locatedPieceFile = readLocatedPieceFile({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      path: createPathPort({ flavour: "posix", workingDirectory: () => installRoot.value }),
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: row.installedClauses })
          .mockReturnValueOnce({ outcome: "ok", value: piece }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      mechanism: "eslint",
      discipline: {
        version: 1,
        id: cd40.value,
        clauses: [
          {
            kind: "mechanical",
            id: parameterCount.value,
            mechanisms: ["eslint"],
            anchor: { kind: "file" },
            exceptions: "allowed",
            cases: { flag: [], allow: [] },
          },
        ],
      },
    });

    expect(locatedPieceFile).toEqual({
      outcome: "ok",
      value: {
        version: 1,
        discipline: "CD-40",
        mechanism: "eslint",
        clauses: [
          {
            clause: "parameter-count",
            pieceRoot: row.pieceRoot,
            settings: {
              pluginNamespace: row.pluginNamespace,
              reuses: "eslint",
              rule: "max-params",
              authoredCheck: row.authoredCheck,
            },
            editions: { declared: ["1"], default: "1", latest: "1" },
            clauseSettings: {},
          },
        ],
      },
    });
  });
});
