import { assert, describe, expect, it, vi } from "vitest";

import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import {
  DEPENDENCY_SECTIONS,
  dependencySourceOf,
  locatedPackageManifestOf,
  PACKAGE_MANIFEST,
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
