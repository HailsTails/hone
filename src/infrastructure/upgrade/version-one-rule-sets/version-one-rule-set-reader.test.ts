import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { DisciplineFile } from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createClauseId } from "../../../domain/rule-set/upgrade/create-clause-id.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import type {
  ClauseId,
  DisciplineId,
} from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import {
  readDisciplineFile,
  readPieceFile,
  readSummarisedDisciplineFile,
} from "./version-one-rule-set-reader.ts";

const ROOT = "/install";
const INSTALL_ROOT = "/running-install";
const CD_14 = "CD-14";
const WALKER = "walker";
const DISCIPLINE_PATH = "/install/rules/CD-14/discipline.json";
const PIECE_PATH = "/install/mechanisms/audit/CD-14/piece.json";

const fileTextReading = (request: { readonly text: string }): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
  exists: vi.fn(),
  write: vi.fn(),
});

const unreadableFileText = (): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "unreadable", path: "", detail: "ENOENT" },
  }),
  exists: vi.fn(),
  write: vi.fn(),
});

const pathJoiningTo = (request: { readonly joined: string }): PathPort => ({
  join: vi.fn<PathPort["join"]>().mockReturnValue(request.joined),
  relative: vi.fn(),
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  directoryOf: vi.fn(),
  repositoryDirectoryOf: vi.fn(),
  resolve: vi.fn(),
  fromFileUrl: vi.fn(),
});

const FLAG_CASE = {
  name: "class declaration",
  fileName: "src/a.ts",
  source: "class A {}\n",
  expectedLines: [1],
};

const ALLOW_CASE = {
  name: "arrow function",
  fileName: "src/b.ts",
  source: "const b = () => 1;\n",
  expectedLines: [],
};

const DISCIPLINE_TEXT =
  '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}},{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"}]}';

const PIECE_TEXT =
  '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}}]}';

const READ_CLASS_SYNTAX = {
  kind: "mechanical",
  id: "class-syntax",
  mechanisms: ["walker", "eslint"],
  anchor: { kind: "keyword", keyword: "class" },
  exceptions: "allowed",
  cases: { flag: [FLAG_CASE], allow: [ALLOW_CASE] },
};

const READ_LIBRARY_CONSTRUCTION = {
  kind: "judgement",
  id: "library-construction",
  enforcedBy: "review",
};

const READ_DISCIPLINE = {
  version: 1,
  id: "CD-14",
  clauses: [READ_CLASS_SYNTAX, READ_LIBRARY_CONSTRUCTION],
};

const PIECE = {
  version: 1,
  discipline: "CD-14",
  mechanism: "walker",
  clauses: [{ clause: "class-syntax", settings: { module: "class-syntax.ts" } }],
};

const readDiscipline = (request: { readonly text: string; readonly discipline: DisciplineId }) =>
  readDisciplineFile({
    fileText: fileTextReading({ text: request.text }),
    path: DISCIPLINE_PATH,
    discipline: request.discipline,
  });

const createLoadedDiscipline = (request: {
  readonly cd14: DisciplineId;
  readonly classSyntax: ClauseId;
}): DisciplineFile => ({
  version: 1,
  id: request.cd14,
  clauses: [
    {
      kind: "mechanical",
      id: request.classSyntax,
      mechanisms: [WALKER, "eslint"],
      anchor: { kind: "keyword", keyword: "class" },
      exceptions: "allowed",
      cases: { flag: [], allow: [] },
    },
  ],
});

const FIRST_EDITION_ONLY = { declared: ["1"], default: "1", latest: "1" };

const readPiece = (request: {
  readonly cd14: DisciplineId;
  readonly classSyntax: ClauseId;
  readonly text: string;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) =>
  readPieceFile({
    fileText: fileTextReading({ text: request.text }),
    path: pathJoiningTo({ joined: PIECE_PATH }),
    ruleSetRoot: request.ruleSetRoot,
    installRoot: request.installRoot,
    mechanism: WALKER,
    discipline: createLoadedDiscipline({ cd14: request.cd14, classSyntax: request.classSyntax }),
  });

describe("readDisciplineFile", () => {
  it("reads a discipline file, leaving out each clause's summary, which nothing reads", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({ text: DISCIPLINE_TEXT, discipline: cd14.value });

    expect(discipline).toEqual({ outcome: "ok", value: READ_DISCIPLINE });
  });

  it("reads a clause that names no exceptions policy as allowing exceptions", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}},{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: READ_DISCIPLINE,
    });
  });

  it("reads a clause that refuses exceptions", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"refused","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}},{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: {
        ...READ_DISCIPLINE,
        clauses: [{ ...READ_CLASS_SYNTAX, exceptions: "refused" }, READ_LIBRARY_CONSTRUCTION],
      },
    });
  });

  it("allows a case fileName ending .d.ts", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"types/ambient.d.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: {
        ...READ_DISCIPLINE,
        clauses: [
          {
            ...READ_CLASS_SYNTAX,
            cases: {
              flag: [{ ...FLAG_CASE, fileName: "types/ambient.d.ts" }],
              allow: [ALLOW_CASE],
            },
          },
        ],
      },
    });
  });

  it("reads the path it is given", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const fileText = fileTextReading({ text: DISCIPLINE_TEXT });

    readDisciplineFile({
      fileText,
      path: DISCIPLINE_PATH,
      discipline: cd14.value,
    });

    expect(fileText.read).toHaveBeenCalledWith({ path: "/install/rules/CD-14/discipline.json" });
  });

  it("is file-unreadable with the path when the file cannot be read", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const disciplineRead = readDisciplineFile({
      fileText: unreadableFileText(),
      path: DISCIPLINE_PATH,
      discipline: cd14.value,
    });

    expect(disciplineRead).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: DISCIPLINE_PATH, detail: "ENOENT" },
    });
  });

  it("is file-malformed with the path when the text is not JSON", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const disciplineRead = readDisciplineFile({
      fileText: fileTextReading({ text: "{ not json" }),
      path: DISCIPLINE_PATH,
      discipline: cd14.value,
    });

    expect(disciplineRead).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: DISCIPLINE_PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("refuses a document whose shape does not match as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14"}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses"],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    });
  });

  it("is unsupported-version with the found value for a version other than 1", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":2,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}},{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: DISCIPLINE_PATH, found: 2 },
    });
  });

  it("refuses an id that differs from its folder name as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-15","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}},{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["id"],
              refusal: { kind: "differs-from-folder", folder: "CD-14" },
            },
          ],
        },
      },
    });
  });

  it("refuses a wrong id and a repeated clause id together", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-15","clauses":[{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"},{"kind":"judgement","id":"class-syntax","summary":"no class syntax","enforcedBy":"review"},{"kind":"judgement","id":"library-construction","summary":"wrap libraries in factories","enforcedBy":"review"}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["id"],
              refusal: { kind: "differs-from-folder", folder: "CD-14" },
            },
            {
              kind: "field-refused",
              path: ["clauses", 2, "id"],
              refusal: { kind: "value-repeated", first: 0 },
            },
          ],
        },
      },
    });
  });

  it("refuses duplicate clause ids as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}},{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 1, "id"],
              refusal: { kind: "value-repeated", first: 0 },
            },
          ],
        },
      },
    });
  });

  it("refuses a mechanical clause listing a mechanism other than audit or eslint", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","not-adopted"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "mechanisms", 1],
              refusal: { kind: "value-not-allowed", allowed: ["walker", "eslint", "audit"] },
            },
          ],
        },
      },
    });
  });

  it("refuses a mechanical clause with no mechanism as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":[],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "mechanisms"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
          ],
        },
      },
    });
  });

  it("refuses a mechanical clause with no flag case as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "cases", "flag"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
          ],
        },
      },
    });
  });

  it("refuses a mechanical clause with no allow case as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "cases", "allow"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
          ],
        },
      },
    });
  });

  it("refuses an allow case with expected lines as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[1]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "cases", "allow", 0, "expectedLines"],
              refusal: { kind: "list-too-long", maximum: 0 },
            },
          ],
        },
      },
    });
  });

  it("refuses a flag case with no expected lines as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "cases", "flag", 0, "expectedLines"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
          ],
        },
      },
    });
  });

  it("reads a case that names the edition it runs under", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1],"edition":"2"}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: {
        ...READ_DISCIPLINE,
        clauses: [
          {
            ...READ_CLASS_SYNTAX,
            cases: { flag: [{ ...FLAG_CASE, edition: "2" }], allow: [ALLOW_CASE] },
          },
        ],
      },
    });
  });

  it("reads a case that declares the layers it runs under, each reaching every earlier layer", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const applicationFolder = createRepoPath("src/application");
    assert(applicationFolder.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1],"layers":[{"name":"domain","role":"domain","folders":["src/domain"]},{"name":"application","role":"application","folders":["src/application"]}]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: {
        ...READ_DISCIPLINE,
        clauses: [
          {
            ...READ_CLASS_SYNTAX,
            cases: {
              flag: [
                {
                  ...FLAG_CASE,
                  layers: [
                    { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
                    {
                      name: "application",
                      role: "application",
                      folders: [applicationFolder.value],
                      reaches: ["domain"],
                    },
                  ],
                },
              ],
              allow: [ALLOW_CASE],
            },
          },
        ],
      },
    });
  });

  it("refuses a case edition that is not a whole number as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"src/a.ts","source":"class A {}\\n","expectedLines":[1],"edition":"latest"}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "cases", "flag", 0, "edition"],
              refusal: { kind: "text-misformed", form: "edition" },
            },
          ],
        },
      },
    });
  });

  it("refuses a case fileName that is not a RepoPath as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"mechanical","id":"class-syntax","summary":"no class syntax","mechanisms":["walker","eslint"],"anchor":{"kind":"keyword","keyword":"class"},"exceptions":"allowed","cases":{"flag":[{"name":"class declaration","fileName":"../a.ts","source":"class A {}\\n","expectedLines":[1]}],"allow":[{"name":"arrow function","fileName":"src/b.ts","source":"const b = () => 1;\\n","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "cases", "flag", 0, "fileName"],
              refusal: { kind: "text-misformed", form: "repo-path" },
            },
          ],
        },
      },
    });
  });
  it("refuses the cases of every clause at once, each named by its own place", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readDiscipline({
      text: '{"version":1,"id":"CD-14","clauses":[{"kind":"judgement","id":"reviewed","summary":"","enforcedBy":"review"},{"kind":"mechanical","id":"first","summary":"","mechanisms":["walker"],"anchor":{"kind":"file"},"cases":{"flag":[],"allow":[{"name":"kept","fileName":"a.ts","source":"","expectedLines":[]}]}},{"kind":"mechanical","id":"second","summary":"","mechanisms":["walker"],"anchor":{"kind":"file"},"cases":{"flag":[{"name":"layered","fileName":"a.ts","source":"","expectedLines":[1],"layers":[{"name":"app","role":"application","folders":["src/app"],"reaches":["core"]}]}],"allow":[{"name":"kept","fileName":"a.ts","source":"","expectedLines":[]}]}}]}',
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: DISCIPLINE_PATH,
        fault: {
          kind: "clause-cases-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["clauses", 1, "cases", "flag"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
            {
              kind: "case-layers-refused",
              sourceCase: "layered",
              fault: { kind: "later-layer-reached", layer: "app", reached: "core" },
            },
          ],
        },
      },
    });
  });
});

describe("readSummarisedDisciplineFile", () => {
  it("reads a discipline file with each clause's summary beside it", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readSummarisedDisciplineFile({
      fileText: fileTextReading({ text: DISCIPLINE_TEXT }),
      path: DISCIPLINE_PATH,
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "ok",
      value: {
        file: READ_DISCIPLINE,
        summaries: new Map([
          ["class-syntax", "no class syntax"],
          ["library-construction", "wrap libraries in factories"],
        ]),
      },
    });
  });

  it("refuses a discipline file that is not JSON", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");

    const discipline = readSummarisedDisciplineFile({
      fileText: fileTextReading({ text: "{" }),
      path: DISCIPLINE_PATH,
      discipline: cd14.value,
    });

    expect(discipline).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: DISCIPLINE_PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });
});

describe("readPieceFile", () => {
  it("reads <ruleSetRoot>/mechanisms/<mechanism>/<discipline>/piece.json into a piece file", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: PIECE_TEXT,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        ...PIECE,
        clauses: [
          {
            clause: "class-syntax",
            settings: { module: "class-syntax.ts" },
            clauseSettings: {},
            editions: FIRST_EDITION_ONLY,
          },
        ],
      },
    });
  });

  it("reads declared editions with the first as the default and the last as the latest", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const clause = {
      clause: "class-syntax",
      settings: { module: "class-syntax.ts" },
      editions: ["1", "2"],
    };

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"editions":["1","2"]}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        ...PIECE,
        clauses: [
          {
            ...clause,
            clauseSettings: {},
            editions: { declared: ["1", "2"], default: "1", latest: "2" },
          },
        ],
      },
    });
  });

  it.each([
    {
      name: "editions out of order",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"editions":["2","1"]}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "editions", 1],
              refusal: { kind: "entry-out-of-order", previous: "2" },
            },
          ],
        },
      },
    },
    {
      name: "an edition that is not a whole number",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"editions":["1","two"]}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "editions", 1],
              refusal: { kind: "text-misformed", form: "edition" },
            },
          ],
        },
      },
    },
    {
      name: "no editions",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"editions":[]}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "editions", 0],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    },
  ])("refuses $name as $refusal.kind", ({ text, refusal }) => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: { ...refusal, path: PIECE_PATH },
    });
  });

  it("refuses a clause setting named edition as reserved for the clause's editions", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"edition":{"default":"1"}}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "edition"],
              refusal: { kind: "setting-reserved-for-editions" },
            },
          ],
        },
      },
    });
  });

  it("refuses a flag case that runs under an edition the piece does not declare", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = { ruleSetRoot: ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const secondEditionDiscipline: DisciplineFile = {
      version: 1,
      id: cd14.value,
      clauses: [
        {
          kind: "mechanical",
          id: classSyntax.value,
          mechanisms: [WALKER],
          anchor: { kind: "keyword", keyword: "class" },
          exceptions: "allowed",
          cases: {
            flag: [
              {
                ...FLAG_CASE,
                fileName: repoPathSchema.parse(FLAG_CASE.fileName),
                edition: secondEdition.value,
              },
            ],
            allow: [],
          },
        },
      ],
    };

    const piece = readPieceFile({
      fileText: fileTextReading({ text: PIECE_TEXT }),
      path: pathJoiningTo({ joined: PIECE_PATH }),
      ...roots,
      mechanism: WALKER,
      discipline: secondEditionDiscipline,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "editions", "declared"],
              refusal: {
                kind: "case-edition-undeclared",
                edition: "2",
                sourceCase: FLAG_CASE.name,
              },
            },
          ],
        },
      },
    });
  });

  it("refuses an allow case that runs under an edition the piece does not declare", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = { root: ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { root, installRoot } = roots;
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const secondEditionDiscipline: DisciplineFile = {
      version: 1,
      id: cd14.value,
      clauses: [
        {
          kind: "mechanical",
          id: classSyntax.value,
          mechanisms: [WALKER],
          anchor: { kind: "keyword", keyword: "class" },
          exceptions: "allowed",
          cases: {
            flag: [],
            allow: [
              {
                ...ALLOW_CASE,
                fileName: repoPathSchema.parse(ALLOW_CASE.fileName),
                edition: secondEdition.value,
              },
            ],
          },
        },
      ],
    };

    const piece = readPieceFile({
      fileText: fileTextReading({ text: PIECE_TEXT }),
      path: pathJoiningTo({ joined: PIECE_PATH }),
      ruleSetRoot: root,
      installRoot,
      mechanism: WALKER,
      discipline: secondEditionDiscipline,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "editions", "declared"],
              refusal: {
                kind: "case-edition-undeclared",
                edition: "2",
                sourceCase: ALLOW_CASE.name,
              },
            },
          ],
        },
      },
    });
  });

  it("refuses a piece declaring a mechanism other than audit or eslint", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"not-adopted","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["mechanism"],
              refusal: { kind: "value-not-allowed", allowed: ["walker", "eslint", "audit"] },
            },
          ],
        },
      },
    });
  });

  it("keeps each entry's settings uninterpreted", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const clause = { clause: "class-syntax", settings: { anything: [1, "two"] } };

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"anything":[1,"two"]}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        ...PIECE,
        clauses: [{ ...clause, clauseSettings: {}, editions: FIRST_EDITION_ONLY }],
      },
    });
  });

  it("reads each declared clause setting beside the mechanism settings", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const clauseSettings = {
      convention: { default: "camelCase", choices: ["camelCase", "snake_case"] },
      confinedPackages: { default: [] },
    };
    const clause = {
      clause: "class-syntax",
      settings: { module: "class-syntax.ts" },
      clauseSettings,
    };

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"convention":{"default":"camelCase","choices":["camelCase","snake_case"]},"confinedPackages":{"default":[]}}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: { ...PIECE, clauses: [{ ...clause, editions: FIRST_EDITION_ONLY }] },
    });
  });

  it.each([
    {
      name: "a declaration with no default",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"convention":{"choices":["camelCase"]}}}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "convention", "default"],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    },
    {
      name: "a declaration with an unknown field",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"convention":{"default":"camelCase","values":[]}}}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "convention", "values"],
              refusal: { kind: "key-not-allowed" },
            },
          ],
        },
      },
    },
    {
      name: "empty choices",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"convention":{"default":"camelCase","choices":[]}}}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "convention", "choices"],
              refusal: { kind: "list-too-short", minimum: 1 },
            },
          ],
        },
      },
    },
    {
      name: "an empty key",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"":{"default":[]}}}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", ""],
              refusal: { kind: "key-not-allowed" },
            },
          ],
        },
      },
    },
    {
      name: "a choice of another JSON kind",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"convention":{"default":"camelCase","choices":["camelCase",1]}}}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "convention", "choices", 1],
              refusal: { kind: "kind-unlike-default", expected: "string" },
            },
          ],
        },
      },
    },
    {
      name: "a default outside its choices",
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"convention":{"default":"camelCase","choices":["snake_case"]}}}]}',
      refusal: {
        kind: "rule-set-invalid",
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "convention", "default"],
              refusal: { kind: "default-not-a-choice" },
            },
          ],
        },
      },
    },
  ])("refuses $name as $refusal.kind", ({ text, refusal }) => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text,
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: { ...refusal, path: PIECE_PATH },
    });
  });

  it("refuses every fault of every clause together", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"},"clauseSettings":{"allowed":{"default":[],"choices":[[],"none"]}}},{"clause":"class-syntax-two","settings":{"module":"class-syntax.ts"},"editions":["1","1"]}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clauseSettings", "allowed", "choices", 1],
              refusal: { kind: "kind-unlike-default", expected: "array" },
            },
            {
              kind: "field-refused",
              path: ["clauses", 1, "editions", 1],
              refusal: { kind: "entry-out-of-order", previous: "1" },
            },
            {
              kind: "field-refused",
              path: ["clauses", 1, "clause"],
              refusal: { kind: "clause-undeclared", discipline: "CD-14" },
            },
          ],
        },
      },
    });
  });

  it("reads the joined piece path", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText = fileTextReading({ text: PIECE_TEXT });

    readPieceFile({
      fileText,
      path: pathJoiningTo({ joined: PIECE_PATH }),
      ruleSetRoot: root.value,
      installRoot: installRoot.value,
      mechanism: WALKER,
      discipline: createLoadedDiscipline({ cd14: cd14.value, classSyntax: classSyntax.value }),
    });

    expect(fileText.read).toHaveBeenCalledWith({
      path: "/install/mechanisms/audit/CD-14/piece.json",
    });
  });

  it("is file-unreadable with the path when the piece cannot be read", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const pieceRead = readPieceFile({
      fileText: unreadableFileText(),
      path: pathJoiningTo({ joined: PIECE_PATH }),
      ruleSetRoot: root.value,
      installRoot: installRoot.value,
      mechanism: WALKER,
      discipline: createLoadedDiscipline({ cd14: cd14.value, classSyntax: classSyntax.value }),
    });

    expect(pieceRead).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: PIECE_PATH, detail: "ENOENT" },
    });
  });

  it("refuses a document whose shape does not match as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14"}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            { kind: "field-refused", path: ["mechanism"], refusal: { kind: "missing" } },
            {
              kind: "field-refused",
              path: ["clauses"],
              refusal: { kind: "missing" },
            },
          ],
        },
      },
    });
  });

  it("is unsupported-version with the found value for a version other than 1", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":3,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: PIECE_PATH, found: 3 },
    });
  });

  it("refuses a discipline that differs from its folder name as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-15","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["discipline"],
              refusal: { kind: "differs-from-folder", folder: "CD-14" },
            },
          ],
        },
      },
    });
  });

  it("refuses a mechanism that differs from its folder name as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"eslint","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["mechanism"],
              refusal: { kind: "differs-from-folder", folder: "walker" },
            },
          ],
        },
      },
    });
  });

  it("refuses a clause id not in the discipline as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"no-such-clause","settings":{}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 0, "clause"],
              refusal: { kind: "clause-undeclared", discipline: "CD-14" },
            },
          ],
        },
      },
    });
  });

  it("refuses duplicate clause entries as rule-set-invalid", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot(ROOT);
    assert(ruleSetRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-14","mechanism":"walker","clauses":[{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}},{"clause":"class-syntax","settings":{"module":"class-syntax.ts"}}]}',
      ruleSetRoot: ruleSetRoot.value,
      installRoot: installRoot.value,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["clauses", 1, "clause"],
              refusal: { kind: "value-repeated", first: 0 },
            },
          ],
        },
      },
    });
  });

  it("refuses a wrong discipline and a repeated entry together, reading audit as the walker folder", () => {
    const cd14 = createDisciplineId(CD_14);
    assert(cd14.outcome === "ok");
    const classSyntax = createClauseId("class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = { ruleSetRoot: ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { ruleSetRoot, installRoot } = roots;

    const piece = readPiece({
      cd14: cd14.value,
      classSyntax: classSyntax.value,
      text: '{"version":1,"discipline":"CD-15","mechanism":"audit","clauses":[{"clause":"class-syntax","settings":{}},{"clause":"class-syntax","settings":{}}]}',
      ruleSetRoot,
      installRoot,
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        path: PIECE_PATH,
        fault: {
          kind: "version-one-fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["discipline"],
              refusal: { kind: "differs-from-folder", folder: "CD-14" },
            },
            {
              kind: "field-refused",
              path: ["clauses", 1, "clause"],
              refusal: { kind: "value-repeated", first: 0 },
            },
          ],
        },
      },
    });
  });
});
