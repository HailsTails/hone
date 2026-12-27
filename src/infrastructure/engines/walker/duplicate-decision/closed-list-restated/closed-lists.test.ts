import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./closed-lists.ts";

const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const ADDRESS: CheckAddressText = "duplicate-decision#closed-list-restated";

const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/rules/typescript/duplicate-decision/closed-list-restated",
  settingValues: {},
  settings: { module: "closed-lists.ts" },
} satisfies Omit<CheckBinding, "edition">;

const REPOSITORY = {
  readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<WalkerRepository, "files">;

describe("closed lists restating a union", () => {
  it.each([
    { name: "JavaScript source", fileName: "src/sides.js" },
    { name: "declaration source", fileName: "src/sides.d.ts" },
  ])("skips $name without reading it", ({ fileName }) => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "a top-level list of the union's members in another order",
      source: 'type Side = "left" | "right";\nconst SIDES = ["right", "left"];\n',
      expected: [
        {
          check: ADDRESS,
          file: "src/sides.ts",
          anchor: { line: 2, column: 14 },
          snippet: '["right", "left"]',
        },
      ],
    },
    {
      name: "a top-level list declared with let",
      source: 'type Side = "left" | "right";\nlet SIDES = ["left", "right"];\n',
      expected: [
        {
          check: ADDRESS,
          file: "src/sides.ts",
          anchor: { line: 2, column: 14 },
          snippet: '["left", "right"]',
        },
      ],
    },
    {
      name: "a list holding only some of the union's members",
      source: 'type Side = "left" | "right" | "top";\nconst SIDES = ["right", "left"];\n',
      expected: [],
    },
    {
      name: "a list that repeats a member",
      source: 'type Side = "left" | "right";\nconst SIDES = ["right", "left", "right"];\n',
      expected: [],
    },
    {
      name: "a union with a member that is not a string",
      source: 'type Side = "left" | "right" | 0;\nconst SIDES = ["right", "left"];\n',
      expected: [],
    },
    {
      name: "a list with a member that is not a string",
      source: 'type Side = "left" | "right";\nconst SIDES = ["right", "left", left];\n',
      expected: [],
    },
    {
      name: "a list written with template literals",
      source: 'type Side = "left" | "right";\nconst SIDES = [`right`, `left`];\n',
      expected: [
        {
          check: ADDRESS,
          file: "src/sides.ts",
          anchor: { line: 2, column: 14 },
          snippet: "[`right`, `left`]",
        },
      ],
    },
  ])("reads $name", ({ source, expected }) => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/sides.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true);
    const observers = fileCheck.value.createObservers({
      sourceFile: tree,
      createAnchor: vi
        .fn<(request: { readonly position: number }) => Anchor>()
        .mockReturnValue({ line: 2, column: 14 }),
    });
    assert(observers.readNode !== undefined);
    const [union, listed] = tree.statements;
    assert(union !== undefined);
    assert(listed !== undefined);
    assert(syntaxApi.isVariableStatement(listed));
    const [listDeclaration] = listed.declarationList.declarations;
    assert(listDeclaration !== undefined);
    const list = listDeclaration.initializer;
    assert(list !== undefined);
    observers.readNode({ node: union });
    observers.readNode({ node: list });
    const fileHits = observers.readHits();

    const hits = prepared.value.readHits();

    expect({ fileHits, hits }).toEqual({ fileHits: [], hits: { outcome: "ok", value: expected } });
  });

  it("flags a list given as the first argument of an enum call", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/sides.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(
      file,
      'type Side = "left" | "right";\nz.enum(["left", "right"]);\n',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const observers = fileCheck.value.createObservers({
      sourceFile: tree,
      createAnchor: vi
        .fn<(request: { readonly position: number }) => Anchor>()
        .mockReturnValue({ line: 2, column: 7 }),
    });
    assert(observers.readNode !== undefined);
    const [union, called] = tree.statements;
    assert(union !== undefined);
    assert(called !== undefined);
    assert(syntaxApi.isExpressionStatement(called));
    assert(syntaxApi.isCallExpression(called.expression));
    const [argument] = called.expression.arguments;
    assert(argument !== undefined);
    observers.readNode({ node: union });
    observers.readNode({ node: argument });
    observers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({
      outcome: "ok",
      value: [
        {
          check: ADDRESS,
          file: "src/sides.ts",
          anchor: { line: 2, column: 7 },
          snippet: '["left", "right"]',
        },
      ],
    });
  });

  it("flags a top-level list under parentheses, as and satisfies", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/sides.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(
      file,
      'type Side = "left" | "right";\nconst SIDES = (["right", "left"] as const) satisfies readonly Side[];\n',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const observers = fileCheck.value.createObservers({
      sourceFile: tree,
      createAnchor: vi
        .fn<(request: { readonly position: number }) => Anchor>()
        .mockReturnValue({ line: 2, column: 15 }),
    });
    assert(observers.readNode !== undefined);
    const [union, wrapped] = tree.statements;
    assert(union !== undefined);
    assert(wrapped !== undefined);
    assert(syntaxApi.isVariableStatement(wrapped));
    const [wrappedDeclaration] = wrapped.declarationList.declarations;
    assert(wrappedDeclaration !== undefined);
    const satisfied = wrappedDeclaration.initializer;
    assert(satisfied !== undefined);
    assert(syntaxApi.isSatisfiesExpression(satisfied));
    assert(syntaxApi.isParenthesizedExpression(satisfied.expression));
    assert(syntaxApi.isAsExpression(satisfied.expression.expression));
    observers.readNode({ node: union });
    observers.readNode({ node: satisfied.expression.expression.expression });
    observers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({
      outcome: "ok",
      value: [
        {
          check: ADDRESS,
          file: "src/sides.ts",
          anchor: { line: 2, column: 15 },
          snippet: '["right", "left"]',
        },
      ],
    });
  });

  it("leaves a list given to a method other than enum, or to enum after its first argument", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/sides.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(
      file,
      'type Side = "left" | "right";\nchart.draw(["left", "right"]);\nz.enum(names, ["left", "right"]);\n',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const observers = fileCheck.value.createObservers({ sourceFile: tree, createAnchor: vi.fn() });
    assert(observers.readNode !== undefined);
    const [union, drawn, enumerated] = tree.statements;
    assert(union !== undefined);
    assert(drawn !== undefined);
    assert(syntaxApi.isExpressionStatement(drawn));
    assert(syntaxApi.isCallExpression(drawn.expression));
    const [drawnList] = drawn.expression.arguments;
    assert(drawnList !== undefined);
    assert(enumerated !== undefined);
    assert(syntaxApi.isExpressionStatement(enumerated));
    assert(syntaxApi.isCallExpression(enumerated.expression));
    const [, enumeratedList] = enumerated.expression.arguments;
    assert(enumeratedList !== undefined);
    observers.readNode({ node: union });
    observers.readNode({ node: drawnList });
    observers.readNode({ node: enumeratedList });
    observers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({ outcome: "ok", value: [] });
  });

  it("leaves a list declared inside a function", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/sides.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(
      file,
      'type Side = "left" | "right";\nfunction sides() { const SIDES = ["right", "left"]; }\n',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const observers = fileCheck.value.createObservers({ sourceFile: tree, createAnchor: vi.fn() });
    assert(observers.readNode !== undefined);
    const [union, declared] = tree.statements;
    assert(union !== undefined);
    assert(declared !== undefined);
    assert(syntaxApi.isFunctionDeclaration(declared));
    assert(declared.body !== undefined);
    const [local] = declared.body.statements;
    assert(local !== undefined);
    assert(syntaxApi.isVariableStatement(local));
    const [localDeclaration] = local.declarationList.declarations;
    assert(localDeclaration !== undefined);
    const list = localDeclaration.initializer;
    assert(list !== undefined);
    observers.readNode({ node: union });
    observers.readNode({ node: list });
    observers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({ outcome: "ok", value: [] });
  });

  it.each([
    {
      name: "flags a list whose union is in a file it imports",
      listSource: 'import type { Side } from "./side.ts";\nconst SIDES = ["left", "right"];\n',
      expected: [
        {
          check: ADDRESS,
          file: "src/sides.ts",
          anchor: { line: 2, column: 14 },
          snippet: '["left", "right"]',
        },
      ],
    },
    {
      name: "leaves a list whose union is in a file it does not import",
      listSource: 'import type { Other } from "./other.ts";\nconst SIDES = ["left", "right"];\n',
      expected: [],
    },
  ])("$name", ({ listSource, expected }) => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const unionFile = repoPathSchema.parse("src/side.ts");
    const listFile = repoPathSchema.parse("src/sides.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: { ...REPOSITORY, files: [unionFile, listFile] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const unionCheck = prepared.value.createFileCheck({ file: unionFile, readText: vi.fn() });
    const listCheck = prepared.value.createFileCheck({ file: listFile, readText: vi.fn() });
    assert(unionCheck.outcome === "ok");
    assert(unionCheck.value.kind === "syntax");
    assert(listCheck.outcome === "ok");
    assert(listCheck.value.kind === "syntax");
    const unionTree = parsed.value.parse({
      fileName: unionFile,
      source: 'export type Side = "left" | "right";\n',
    });
    const listTree = parsed.value.parse({ fileName: listFile, source: listSource });
    const unionObservers = unionCheck.value.createObservers({
      sourceFile: unionTree,
      createAnchor: vi.fn(),
    });
    const listObservers = listCheck.value.createObservers({
      sourceFile: listTree,
      createAnchor: vi.fn().mockReturnValue({ line: 2, column: 14 }),
    });
    assert(unionObservers.readNode !== undefined);
    assert(listObservers.readNode !== undefined);
    const [union] = unionTree.statements;
    const [imported, listed] = listTree.statements;
    assert.isDefined(union);
    assert.isDefined(imported);
    assert.isDefined(listed);
    assert(syntaxApi.isVariableStatement(listed));
    const [listedDeclaration] = listed.declarationList.declarations;
    assert.isDefined(listedDeclaration);
    const list = listedDeclaration.initializer;
    assert(list !== undefined);
    listObservers.readNode({ node: imported });
    listObservers.readNode({ node: list });
    listObservers.readHits();
    unionObservers.readNode({ node: union });
    unionObservers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({ outcome: "ok", value: expected });
  });
});
