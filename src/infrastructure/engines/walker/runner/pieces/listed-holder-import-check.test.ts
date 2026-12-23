import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { Layer } from "../../../../../domain/settings/conventions.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import {
  createLayerRoleJudge,
  createListedHolderImportCheck,
  type ListedHolderImport,
  mapSiteToHolderTarget,
  readDeclaredLayers,
} from "./listed-holder-import-check.ts";
import { textsDisk } from "./walker-disk.ts";
import type { WalkerRepository } from "./walker-piece.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const BINDING: CheckBinding = {
  address: "example-symptom#example-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/example-symptom/example-check",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "example-check.ts" },
};

const REPOSITORY = {
  readPresence: () => "present",
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: DEFAULT_TEST_FILES,
} satisfies Omit<WalkerRepository, "files">;

const FILE = repoPathSchema.parse("src/application/a.ts");

const DOMAIN_LAYER = {
  name: "domain",
  role: "domain",
  folders: [repoPathSchema.parse("src/domain")],
  reaches: [],
} as const;

const APPLICATION_LAYER = {
  name: "application",
  role: "application",
  folders: [repoPathSchema.parse("src/application")],
  reaches: ["domain"],
} as const;

describe("createListedHolderImportCheck", () => {
  it("leaves a test file unjudged when the check judges source files only", () => {
    const file = repoPathSchema.parse("src/application/a.test.ts");
    const prepared = createListedHolderImportCheck({
      readHolders: readDeclaredLayers,
      judgeHolder: createLayerRoleJudge(new Set(["application"])),
      judgedFiles: "source files",
      found: vi.fn<(sight: ListedHolderImport<Layer>) => string | undefined>(),
    }).createPreparedCheck({
      bindings: [{ ...BINDING, conventions: ["layers"] }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi: SYNTAX_API,
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: 'import { b } from "../domain/b.ts";\n' }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });

  it("judges a test file when the check judges every file", () => {
    const file = repoPathSchema.parse("src/application/a.test.ts");
    const prepared = createListedHolderImportCheck({
      readHolders: readDeclaredLayers,
      judgeHolder: createLayerRoleJudge(new Set(["application"])),
      judgedFiles: "every file",
      found: vi.fn<(sight: ListedHolderImport<Layer>) => string | undefined>(),
    }).createPreparedCheck({
      bindings: [{ ...BINDING, conventions: ["layers"] }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi: SYNTAX_API,
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: 'import { b } from "../domain/b.ts";\n' }),
    });

    expect(fileCheck).toEqual({
      outcome: "ok",
      value: { kind: "syntax", createObservers: expect.any(Function) },
    });
  });

  it("words a relative import's sight as a hit at the specifier", () => {
    const target = repoPathSchema.parse("src/domain/b.ts");
    const source = 'import { b } from "../domain/b.ts";\n';
    const found = vi
      .fn<(sight: ListedHolderImport<Layer>) => string | undefined>()
      .mockReturnValue("found");
    const prepared = createListedHolderImportCheck({
      readHolders: readDeclaredLayers,
      judgeHolder: createLayerRoleJudge(new Set(["application"])),
      judgedFiles: "every file",
      found,
    }).createPreparedCheck({
      bindings: [{ ...BINDING, conventions: ["layers"] }],
      repository: { ...REPOSITORY, files: [FILE, target] },
      syntaxApi: SYNTAX_API,
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: FILE,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = SYNTAX_API.createSourceFile(
      FILE,
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const anchor: Anchor = { line: 1, column: 20 };
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue(anchor);
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor });
    const { readNode } = observers;
    assert(readNode !== undefined);
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([
      {
        check: "example-symptom#example-check",
        anchor,
        snippet: "application imports found: ../domain/b.ts",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 19 });
  });

  it("hands a relative import's holder, target and target holder to the check", () => {
    const target = repoPathSchema.parse("src/domain/b.ts");
    const source = 'import { b } from "../domain/b.ts";\n';
    const found = vi
      .fn<(sight: ListedHolderImport<Layer>) => string | undefined>()
      .mockReturnValue("found");
    const prepared = createListedHolderImportCheck({
      readHolders: readDeclaredLayers,
      judgeHolder: createLayerRoleJudge(new Set(["application"])),
      judgedFiles: "every file",
      found,
    }).createPreparedCheck({
      bindings: [{ ...BINDING, conventions: ["layers"] }],
      repository: { ...REPOSITORY, files: [FILE, target] },
      syntaxApi: SYNTAX_API,
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: FILE,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = SYNTAX_API.createSourceFile(
      FILE,
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: vi.fn() });
    const { readNode } = observers;
    assert(readNode !== undefined);
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);

    readNode({ node: statement });

    expect(found).toHaveBeenCalledExactlyOnceWith({
      syntaxApi: SYNTAX_API,
      node: statement,
      holder: APPLICATION_LAYER,
      target,
      targetHolder: DOMAIN_LAYER,
      files: new Set([FILE, target]),
      generated: [],
    });
  });

  it.each([
    { name: "an outside package", source: 'import { z } from "zod";\n' },
    { name: "a computed specifier", source: "const later = import(name);\n" },
  ] as const)("hands no import of $name to the check", ({ source }) => {
    const found = vi.fn<(sight: ListedHolderImport<Layer>) => string | undefined>();
    const prepared = createListedHolderImportCheck({
      readHolders: readDeclaredLayers,
      judgeHolder: createLayerRoleJudge(new Set(["application"])),
      judgedFiles: "every file",
      found,
    }).createPreparedCheck({
      bindings: [{ ...BINDING, conventions: ["layers"] }],
      repository: { ...REPOSITORY, files: [FILE] },
      syntaxApi: SYNTAX_API,
      layers: [DOMAIN_LAYER, APPLICATION_LAYER],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: FILE,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = SYNTAX_API.createSourceFile(
      FILE,
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: vi.fn() });
    const { readNode } = observers;
    assert(readNode !== undefined);
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([]);
    expect(found).not.toHaveBeenCalled();
  });

  it.each([
    { name: "a layer whose role the check does not judge", file: "src/domain/b.ts" },
    { name: "no layer", file: "scripts/b.ts" },
    { name: "a generated folder", file: "src/application/dist/b.ts" },
    { name: "a generated file", file: "src/application/client.ts" },
    { name: "a file that is not source", file: "src/application/b.json" },
  ] as const)("skips a file in $name", ({ file }) => {
    const paths = everyOk({
      entries: ["src/domain", "src/application", "src/application/client.ts", file] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [domain, application, client, filePath] = paths.value;
    const found = vi.fn<(sight: ListedHolderImport<Layer>) => string | undefined>();
    const prepared = createListedHolderImportCheck({
      readHolders: readDeclaredLayers,
      judgeHolder: createLayerRoleJudge(new Set(["application"])),
      judgedFiles: "every file",
      found,
    }).createPreparedCheck({
      bindings: [{ ...BINDING, conventions: ["layers"] }],
      repository: { ...REPOSITORY, files: [filePath] },
      syntaxApi: SYNTAX_API,
      layers: [
        { name: "domain", role: "domain", folders: [domain], reaches: [] },
        { name: "application", role: "application", folders: [application], reaches: ["domain"] },
      ],
      generated: [{ files: [client], outsideParty: "openapi-generator" }],
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: filePath,
      readText: () => ({ outcome: "ok", value: "" }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });
});

describe("mapSiteToHolderTarget", () => {
  it("gives a relative specifier's tracked target and the holder it sits in", () => {
    const target = repoPathSchema.parse("src/domain/b.ts");

    const read = mapSiteToHolderTarget({
      site: { site: "literal", text: "../domain/b.ts", start: 19, end: 33, line: 1 },
      file: FILE,
      files: new Set([FILE, target]),
      holders: [DOMAIN_LAYER, APPLICATION_LAYER],
    });

    expect(read).toEqual({
      target,
      targetHolder: DOMAIN_LAYER,
      specifier: "../domain/b.ts",
      start: 19,
    });
  });

  it.each([
    { name: "a computed specifier", site: { site: "computed", line: 1 } },
    {
      name: "a specifier above the repository root",
      site: { site: "literal", text: "../../../gone.ts", start: 19, end: 35, line: 1 },
    },
    { name: "a package", site: { site: "literal", text: "zod", start: 19, end: 22, line: 1 } },
  ] as const)("gives no target for $name", ({ site }) => {
    const read = mapSiteToHolderTarget({
      site,
      file: FILE,
      files: new Set([FILE]),
      holders: [DOMAIN_LAYER, APPLICATION_LAYER],
    });

    expect(read).toBeUndefined();
  });
});
