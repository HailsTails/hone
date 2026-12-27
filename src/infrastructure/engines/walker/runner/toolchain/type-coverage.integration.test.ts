import { assert, describe, expect, it, onTestFinished } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createReadRepositoryCoverage } from "./type-coverage.ts";
import { defaultTypeScriptModules } from "./typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const ARTEFACTS = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../../artefacts`);

const directories = createDefaultDirectoryPort({});

const fileText = createDefaultFileTextPort({});

const directoryTree = createDefaultDirectoryTreePort();

const createScratch = () => {
  directories.create({ path: ARTEFACTS });
  return createFreshDirectory({ parent: ARTEFACTS, prefix: "type-coverage-" });
};

const STEP = { outcome: "ok", value: undefined };

describe("createReadRepositoryCoverage, under real TypeScript", () => {
  it("reads a referenced project's types from its source, before anything is built", () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const repoRoot = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: repoRoot });
    });
    const written = [
      directories.create({ path: absolutePathSchema.parse(`${repoRoot}/shared`) }),
      directories.create({ path: absolutePathSchema.parse(`${repoRoot}/app`) }),
      fileText.write({
        path: `${repoRoot}/shared/tsconfig.json`,
        text: '{"compilerOptions":{"composite":true,"outDir":"dist","rootDir":"."},"files":["count.ts"]}',
      }),
      fileText.write({
        path: `${repoRoot}/shared/count.ts`,
        text: "export const count = (): number => 1;\n",
      }),
      fileText.write({
        path: `${repoRoot}/app/tsconfig.json`,
        text: '{"compilerOptions":{"types":[],"paths":{"shared":["../shared/dist/count"]}},"files":["a.ts"],"references":[{"path":"../shared"}]}',
      }),
      fileText.write({
        path: `${repoRoot}/app/a.ts`,
        text: 'import { count } from "shared";\ncount();\n',
      }),
    ];
    const file = repoPathSchema.parse("app/a.ts");
    const readTypeCoverage = createReadRepositoryCoverage({ syntaxApi: SYNTAX_API, repoRoot });

    const { covered, uncovered } = readTypeCoverage({ files: [file] });

    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();
    assert(typeProgram.outcome === "ok");
    const tree = typeProgram.value.readTree({ file });
    assert(tree !== undefined);
    const call = tree.statements[1];
    assert.isDefined(call);
    assert(SYNTAX_API.isExpressionStatement(call));
    const checker = typeProgram.value.program.getTypeChecker();
    const type = checker.typeToString(checker.getTypeAtLocation(call.expression));

    expect(written).toEqual([STEP, STEP, STEP, STEP, STEP, STEP]);
    expect({ uncovered, type }).toEqual({ uncovered: [], type: "number" });
  });

  it("parses a file that two tsconfigs share once", () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const repoRoot = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: repoRoot });
    });
    const written = [
      directories.create({ path: absolutePathSchema.parse(`${repoRoot}/web`) }),
      directories.create({ path: absolutePathSchema.parse(`${repoRoot}/api`) }),
      fileText.write({ path: `${repoRoot}/count.ts`, text: "export const count = 1;\n" }),
      fileText.write({
        path: `${repoRoot}/web/tsconfig.json`,
        text: '{"compilerOptions":{"types":[]},"files":["a.ts"]}',
      }),
      fileText.write({ path: `${repoRoot}/web/a.ts`, text: 'export * from "../count";\n' }),
      fileText.write({
        path: `${repoRoot}/api/tsconfig.json`,
        text: '{"compilerOptions":{"types":[]},"files":["a.ts"]}',
      }),
      fileText.write({ path: `${repoRoot}/api/a.ts`, text: 'export * from "../count";\n' }),
    ];
    const readTypeCoverage = createReadRepositoryCoverage({ syntaxApi: SYNTAX_API, repoRoot });

    const { covered } = readTypeCoverage({
      files: [repoPathSchema.parse("web/a.ts"), repoPathSchema.parse("api/a.ts")],
    });

    const [webFiles, apiFiles] = covered;
    assert.isDefined(webFiles);
    assert.isDefined(apiFiles);
    const web = webFiles.createTypeProgram();
    const api = apiFiles.createTypeProgram();
    assert(web.outcome === "ok");
    assert(api.outcome === "ok");
    const shared = repoPathSchema.parse("count.ts");
    const webTree = web.value.readTree({ file: shared });
    const apiTree = api.value.readTree({ file: shared });

    expect(written).toEqual([STEP, STEP, STEP, STEP, STEP, STEP, STEP]);
    expect(webTree).toBeDefined();
    expect(webTree).toBe(apiTree);
  });

  it("names a tsconfig that TypeScript reads with an error, and what the error says", () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const repoRoot = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: repoRoot });
    });
    const written = [
      fileText.write({
        path: `${repoRoot}/tsconfig.json`,
        text: '{"extends":"./missing.json","files":["a.ts"]}',
      }),
      fileText.write({ path: `${repoRoot}/a.ts`, text: "export const a = 1;\n" }),
    ];
    const file = repoPathSchema.parse("a.ts");
    const readTypeCoverage = createReadRepositoryCoverage({ syntaxApi: SYNTAX_API, repoRoot });

    const { covered } = readTypeCoverage({ files: [file] });

    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();

    expect(written).toEqual([STEP, STEP]);
    expect(typeProgram).toEqual({
      outcome: "failed",
      error: {
        reason: "tsconfig-invalid",
        tsconfig: "tsconfig.json",
        refusal: {
          kind: "parser-text",
          parser: "typescript",
          text: expect.stringContaining("missing.json"),
        },
        files: 1,
      },
    });
  });
});
