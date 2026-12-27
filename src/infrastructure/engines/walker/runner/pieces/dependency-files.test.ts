import { assert, describe, expect, it, vi } from "vitest";

import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import {
  DEPENDENCY_SECTIONS,
  dependencySourceOf,
  locatedPackageManifestOf,
  PACKAGE_MANIFEST,
  readPnpmCatalogSpecifiers,
  readPnpmWorkspacePackages,
  WORKFLOW,
} from "./dependency-files.ts";
import type { WalkerFile } from "./walker-piece.ts";

describe("workflow files", () => {
  it("recognises GitLab separately from the other supported workflow files", () => {
    const gitlab = WORKFLOW.exec(".gitlab-ci.yaml");
    const github = WORKFLOW.exec(".github/workflows/check.yml");
    const nested = WORKFLOW.exec("packages/.gitlab-ci.yaml");

    assert.isNotNull(gitlab);
    assert.isNotNull(github);
    expect(gitlab.groups).toEqual({ gitlab: ".gitlab-ci.yaml" });
    expect(github.groups).toEqual({ gitlab: undefined });
    expect(nested).toBeNull();
  });
});

describe("DEPENDENCY_SECTIONS", () => {
  it("lists the manifest sections that install dependencies", () => {
    expect(DEPENDENCY_SECTIONS).toEqual([
      "dependencies",
      "devDependencies",
      "optionalDependencies",
    ]);
  });
});

describe("dependencySourceOf", () => {
  it.each(["src/index.ts", "packages/example/dist/package.json"])(
    "skips %s without reading it",
    (path) => {
      const readText = vi.fn<WalkerFile["readText"]>();

      const source = dependencySourceOf({
        file: repoPathSchema.parse(path),
        readText,
        accepts: PACKAGE_MANIFEST,
      });

      expect(source).toEqual({ outcome: "ok", value: undefined });
      expect(readText).not.toHaveBeenCalled();
    },
  );
});

describe("locatedPackageManifestOf", () => {
  it("reports a manifest with a trailing comma as unparseable", () => {
    const file = repoPathSchema.parse("packages/example/package.json");

    const manifest = locatedPackageManifestOf({
      file,
      readText: () => ({ outcome: "ok", value: '{"name": "example",}' }),
    });

    expect(manifest).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unparseable",
        file,
        detail: "JSONC parse error 3 at offset 19 (length 1)",
      },
    });
  });

  it("locates a namespaced dependency across CRLF lines and omits intervening comments", () => {
    const source =
      '{\r\n  "devDependencies": {\r\n    "@scope/dev.tool": // check the next release\r\n      "^4.0.0"\r\n  }\r\n}';

    const manifest = locatedPackageManifestOf({
      file: repoPathSchema.parse("package.json"),
      readText: () => ({ outcome: "ok", value: source }),
    });

    expect(manifest).toEqual({
      outcome: "ok",
      value: new Map([
        [
          "devDependencies",
          {
            value: undefined,
            anchor: { line: 2, column: 2 },
            snippet: '"devDependencies"',
            fields: new Map([
              [
                "@scope/dev.tool",
                {
                  value: "^4.0.0",
                  anchor: { line: 3, column: 4 },
                  snippet: '"@scope/dev.tool": "^4.0.0"',
                  fields: new Map(),
                },
              ],
            ]),
          },
        ],
      ]),
    });
  });

  it.each([
    { source: '{"private": null}', fieldValue: null },
    { source: '{"private": true}', fieldValue: true },
    { source: '{"private": false}', fieldValue: false },
    { source: '{"private": 7}', fieldValue: 7 },
    { source: '{"private": ["a"]}', fieldValue: undefined },
  ])("gives the field in $source its value and names only its key", ({ source, fieldValue }) => {
    const manifest = locatedPackageManifestOf({
      file: repoPathSchema.parse("package.json"),
      readText: () => ({ outcome: "ok", value: source }),
    });

    expect(manifest).toEqual({
      outcome: "ok",
      value: new Map([
        [
          "private",
          {
            value: fieldValue,
            anchor: { line: 1, column: 1 },
            snippet: '"private"',
            fields: new Map(),
          },
        ],
      ]),
    });
  });

  it("uses the last value and anchor when a property is repeated", () => {
    const source =
      '{\n  "packageManager": "pnpm@1.2.3",\n  "packageManager": /* latest */ "pnpm@2"\n}';

    const manifest = locatedPackageManifestOf({
      file: repoPathSchema.parse("package.json"),
      readText: () => ({ outcome: "ok", value: source }),
    });

    expect(manifest).toEqual({
      outcome: "ok",
      value: new Map([
        [
          "packageManager",
          {
            value: "pnpm@2",
            anchor: { line: 3, column: 2 },
            snippet: '"packageManager": "pnpm@2"',
            fields: new Map(),
          },
        ],
      ]),
    });
  });

  it.each(["null", '"name"', "7", '["name"]'])("returns no fields for %s", (source) => {
    const manifest = locatedPackageManifestOf({
      file: repoPathSchema.parse("package.json"),
      readText: () => ({ outcome: "ok", value: source }),
    });

    expect(manifest).toEqual({ outcome: "ok", value: new Map() });
  });
});

describe("readPnpmCatalogSpecifiers", () => {
  it("locates nested default and named entries without repeating an aliased catalog", () => {
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value:
        'catalog:\r\n  mode: prefer\r\n  entries: &shared\r\n    "@scope/tool": "^1.2.3" # current\r\ncatalogs:\r\n  shared: *shared\r\n  tools: { other: 4.5.6 }\r\n',
    });

    const catalog = readPnpmCatalogSpecifiers({
      file: repoPathSchema.parse("packages/example/pnpm-workspace.yaml"),
      readText,
    });

    expect(readText).toHaveBeenCalledOnce();
    expect(catalog).toEqual({
      outcome: "ok",
      value: [
        {
          specifier: "^1.2.3",
          anchor: { line: 4, column: 4 },
          snippet: '"@scope/tool": "^1.2.3"',
        },
        {
          specifier: "4.5.6",
          anchor: { line: 7, column: 11 },
          snippet: "other: 4.5.6",
        },
      ],
    });
  });

  it("reports a malformed workspace file as unparseable", () => {
    const file = repoPathSchema.parse("pnpm-workspace.yaml");

    const catalog = readPnpmCatalogSpecifiers({
      file,
      readText: () => ({ outcome: "ok", value: "catalog: { dependency: ^1.2.3" }),
    });

    assert(catalog.outcome === "failed");
    assert(catalog.error.kind === "file-unparseable");
    const { detail } = catalog.error;
    expect(detail.length).toBeGreaterThan(0);
    expect(catalog).toEqual({
      outcome: "failed",
      error: { kind: "file-unparseable", file, detail },
    });
  });
});

describe("readPnpmWorkspacePackages", () => {
  it.each([
    {
      name: "the string entries of a pnpm-workspace.yaml's packages list",
      file: "pnpm-workspace.yaml",
      text: "packages:\n  - packages/*\n  - '!packages/legacy'\n  - 4\n",
      read: { outcome: "ok", value: ["packages/*", "!packages/legacy"] },
    },
    {
      name: "no packages from a pnpm-workspace.yaml that lists none",
      file: "pnpm-workspace.yaml",
      text: "catalog:\n  zod: 4.0.0\n",
      read: { outcome: "ok", value: [] },
    },
    {
      name: "nothing from a file that is not a pnpm-workspace.yaml",
      file: "package.json",
      text: "packages:\n  - packages/*\n",
      read: { outcome: "ok", value: undefined },
    },
  ] as const)("reads $name", ({ file, text, read: expected }) => {
    const path = repoPathSchema.parse(file);

    const read = readPnpmWorkspacePackages({
      file: path,
      readText: () => ({ outcome: "ok", value: text }),
    });

    expect(read).toEqual(expected);
  });

  it("fails on a pnpm-workspace.yaml it cannot parse", () => {
    const file = repoPathSchema.parse("pnpm-workspace.yaml");

    const read = readPnpmWorkspacePackages({
      file,
      readText: () => ({ outcome: "ok", value: "packages:\n  - a/*\n  - 'b\n" }),
    });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "file-unparseable", file, detail: expect.any(String) },
    });
  });
});
