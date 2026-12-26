import { assert, describe, expect, it, onTestFinished } from "vitest";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createFreshDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { loadTypedOxlint } from "./load-typed-oxlint.ts";

const INSTALL_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

const CLI = `${INSTALL_ROOT}/node_modules/oxlint/bin/oxlint`;

const SOURCE = 'export const value = JSON.parse("1");\n';

const ASSIGNED_ANY = {
  kind: "typed",
  id: "typescript/no-unsafe-assignment",
  options: [],
} as const;

const directories = createDefaultDirectoryPort({});

const fileText = createDefaultFileTextPort({});

const directoryTree = createDefaultDirectoryTreePort();

const createScratch = () => {
  const artefacts = absolutePathSchema.parse(`${INSTALL_ROOT}/artefacts`);
  directories.create({ path: artefacts });
  return createFreshDirectory({ parent: artefacts, prefix: "typed-oxlint-" });
};

const writeFolder = (request: { readonly folder: AbsolutePath; readonly tsconfig: string }) => [
  directories.create({ path: request.folder }),
  fileText.write({ path: `${request.folder}/tsconfig.json`, text: request.tsconfig }),
  fileText.write({ path: `${request.folder}/a.ts`, text: SOURCE }),
];

const STEP = { outcome: "ok", value: undefined };

const WRITTEN = [STEP, STEP, STEP];

describe("loadTypedOxlint, under real Oxlint and tsgolint", () => {
  it("reads types through a tsconfig's references, and names a file no tsconfig covers", async () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const repoRoot = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: repoRoot });
    });
    const app = writeFolder({
      folder: absolutePathSchema.parse(`${repoRoot}/app`),
      tsconfig: '{"files":[],"references":[{"path":"../shared"}]}',
    });
    const shared = writeFolder({
      folder: absolutePathSchema.parse(`${repoRoot}/shared`),
      tsconfig: '{"compilerOptions":{"composite":true},"include":["../app/*.ts"]}',
    });
    const loose = writeFolder({
      folder: absolutePathSchema.parse(`${repoRoot}/loose`),
      tsconfig: '{"files":[]}',
    });
    const covered = repoPathSchema.parse("app/a.ts");
    const uncovered = repoPathSchema.parse("loose/a.ts");
    const loaded = await loadTypedOxlint({
      installRoot: INSTALL_ROOT,
      typeNeed: "needs-types",
      typedChecks: undefined,
    });
    assert(loaded.outcome === "ok");

    const observed = loaded.value({
      cli: CLI,
      folder: repoRoot,
      repoRoot,
      rules: [ASSIGNED_ANY],
      sources: [
        { file: covered, fileName: covered, source: SOURCE },
        { file: uncovered, fileName: uncovered, source: SOURCE },
      ],
    });

    const site = { line: 1, column: 14, spanText: 'value = JSON.parse("1")' };
    expect([app, shared, loose]).toEqual([WRITTEN, WRITTEN, WRITTEN]);
    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [{ ...site, file: covered, rule: ASSIGNED_ANY.id }],
        unread: [uncovered],
        withoutTypes: [{ reason: "no-tsconfig", file: uncovered }],
        looselyTyped: [],
      },
    });
  });

  it("names the tsconfig that tsgolint refuses, from a package's own folder", async () => {
    const scratch = createScratch();
    assert(scratch.outcome === "ok");
    const repoRoot = scratch.value;
    onTestFinished(() => {
      directoryTree.remove({ path: repoRoot });
    });
    const folder = absolutePathSchema.parse(`${repoRoot}/app`);
    const file = repoPathSchema.parse("app/a.ts");
    const app = writeFolder({ folder, tsconfig: '{"compilerOptions":{"baseUrl":"."}}' });
    const loaded = await loadTypedOxlint({
      installRoot: INSTALL_ROOT,
      typeNeed: "needs-types",
      typedChecks: undefined,
    });
    assert(loaded.outcome === "ok");

    const observed = loaded.value({
      cli: CLI,
      folder,
      repoRoot,
      rules: [ASSIGNED_ANY],
      sources: [{ file, fileName: "a.ts", source: SOURCE }],
    });

    expect(app).toEqual(WRITTEN);
    expect(observed).toEqual({
      outcome: "ok",
      value: {
        sites: [],
        unread: [file],
        withoutTypes: [
          {
            reason: "tsconfig-invalid",
            tsconfig: "app/tsconfig.json",
            refusal: {
              kind: "parser-text",
              parser: "oxlint",
              text: expect.stringContaining("baseUrl"),
            },
            files: 1,
          },
        ],
        looselyTyped: [],
      },
    });
  });
});
