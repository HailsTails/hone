import { describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/rule-set-facts.ts";
import type { LintCheckBinding } from "../../../../domain/runner/check-binding.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { editionSchema } from "../../../content-files/edition.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createReviewRunner } from "./runner.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const REVIEW_BINDING = {
  address: "duplicate-decision#review",
  ruleSet: "hone",
  engine: "review",
  anchor: { kind: "file" },
  pieceRoot: "/repo/src/infrastructure/engines/review/duplicate-decision/review",
  settings: {},
  settingValues: {},
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;

const RUN_REQUEST: NamedEngineRunRequest = {
  repoRoot: absolutePathSchema.parse("/repo"),
  installRoot: absolutePathSchema.parse("/repo"),
  files: [],
  trackedPaths: [],
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  bindings: [{ ...REVIEW_BINDING, edition: editionSchema.parse("1") }],
  checks: [
    {
      name: "review",
      symptom: {
        ruleSet: TOOL_RULE_SET,
        name: "duplicate-decision",
        title: "Duplicate decision",
      },
      engines: [{ name: "review" }],
      review: {
        symptomFile: "/repo/rules/typescript/symptoms/duplicate-decision.md",
        pointFiles: ["/repo/rules/rules/one-reason-per-module.md"],
        lenses: ["naming"],
      },
    },
  ],
};

const EMPTY_REPORT = {
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  measured: [],
  inapplicable: [],
  nativeExceptions: [],
};

describe("createReviewRunner", () => {
  it("reads no file and claims none it could measure", () => {
    const runner = createReviewRunner({ fileText: { read: vi.fn() }, path: PATH });

    const scope = { fileScope: runner.fileScope, projectedKinds: runner.projectedKinds };

    expect(scope).toEqual({ fileScope: "none", projectedKinds: [] });
  });

  it("reports the projection missing, and nothing found or measured, when the repository holds no readable projection", async () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/hone.review.json", detail: "ENOENT" },
    });
    const runner = createReviewRunner({ fileText: { read }, path: PATH });

    const ran = await runner.run(RUN_REQUEST);

    expect(ran).toEqual({
      outcome: "ok",
      value: { ...EMPTY_REPORT, projection: "missing", projectionFile: "hone.review.json" },
    });
    expect(read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/hone.review.json" });
  });

  it("reports the projection current when the committed file holds the same JSON in another layout", async () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: `{ "version": 1, "checks": [{ "check": "duplicate-decision#review", "title": "Duplicate decision", "symptom": "rules/typescript/symptoms/duplicate-decision.md", "rules": ["rules/rules/one-reason-per-module.md"], "lenses": [{ "name": "naming", "file": "methods/lenses/naming.md" }] }] }\n`,
    });
    const runner = createReviewRunner({ fileText: { read }, path: PATH });

    const ran = await runner.run(RUN_REQUEST);

    expect(ran).toEqual({
      outcome: "ok",
      value: { ...EMPTY_REPORT, projection: "current", projectionFile: "hone.review.json" },
    });
  });

  it("reports the projection out of date when the committed file holds other checks", async () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: `{ "version": 1, "checks": [] }\n`,
    });
    const runner = createReviewRunner({ fileText: { read }, path: PATH });

    const ran = await runner.run(RUN_REQUEST);

    expect(ran).toEqual({
      outcome: "ok",
      value: { ...EMPTY_REPORT, projection: "out-of-date", projectionFile: "hone.review.json" },
    });
  });

  it("projects the checks it runs to hone.review.json", async () => {
    const projectedText = `{
  "version": 1,
  "checks": [
    {
      "check": "duplicate-decision#review",
      "title": "Duplicate decision",
      "symptom": "rules/typescript/symptoms/duplicate-decision.md",
      "rules": [
        "rules/rules/one-reason-per-module.md"
      ],
      "lenses": [
        {
          "name": "naming",
          "file": "methods/lenses/naming.md"
        }
      ]
    }
  ]
}
`;
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/package.json", detail: "ENOENT" },
    });
    const runner = createReviewRunner({ fileText: { read }, path: PATH });

    const projected = await runner.project(RUN_REQUEST);

    expect(projected).toEqual({
      outcome: "ok",
      value: [{ kind: "write", file: "hone.review.json", text: projectedText }],
    });
  });

  it("projects the files of an install pnpm keeps in its own folder through the package's link, when the link holds the running package", async () => {
    const installRoot = absolutePathSchema.parse(
      "/repo/node_modules/.pnpm/@hailstails+hone@3.2.0/node_modules/@hailstails/hone",
    );
    const manifest = {
      outcome: "ok",
      value: '{ "name": "@hailstails/hone", "version": "3.2.0" }',
    } as const;
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue(manifest);
    const runner = createReviewRunner({ fileText: { read }, path: PATH });

    const projected = await runner.project({
      ...RUN_REQUEST,
      installRoot,
      checks: [
        {
          name: "review",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "duplicate-decision",
            title: "Duplicate decision",
          },
          engines: [{ name: "review" }],
          review: { pointFiles: [], lenses: ["naming"] },
        },
      ],
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "write",
          file: "hone.review.json",
          text: `{
  "version": 1,
  "checks": [
    {
      "check": "duplicate-decision#review",
      "title": "Duplicate decision",
      "rules": [],
      "lenses": [
        {
          "name": "naming",
          "file": "node_modules/@hailstails/hone/methods/lenses/naming.md"
        }
      ]
    }
  ]
}
`,
        },
      ],
    });
    expect(read.mock.calls).toEqual([
      [
        {
          path: "/repo/node_modules/.pnpm/@hailstails+hone@3.2.0/node_modules/@hailstails/hone/package.json",
        },
      ],
      [{ path: "/repo/node_modules/@hailstails/hone/package.json" }],
    ]);
  });

  it("flags no line of any case for any check, since a reviewer applies them", async () => {
    const edition = editionSchema.parse("1");
    const runner = createReviewRunner({ fileText: { read: vi.fn() }, path: PATH });

    const verdicts = await runner.conform({
      bindings: [
        { ...REVIEW_BINDING, edition },
        {
          ...REVIEW_BINDING,
          address: "port-named-for-a-mechanism#review",
          edition,
        },
      ],
      cases: [
        {
          name: "flagged",
          fileName: repoPathSchema.parse("src/a.ts"),
          source: "const a = 1;\n",
          expectedLines: [1],
        },
        {
          name: "clean",
          fileName: repoPathSchema.parse("src/b.ts"),
          source: "const b = 2;\n",
          expectedLines: [],
        },
      ],
    });

    expect(verdicts).toEqual({
      outcome: "ok",
      value: [
        { check: "duplicate-decision#review", caseName: "flagged", flaggedLines: [] },
        { check: "duplicate-decision#review", caseName: "clean", flaggedLines: [] },
        { check: "port-named-for-a-mechanism#review", caseName: "flagged", flaggedLines: [] },
        { check: "port-named-for-a-mechanism#review", caseName: "clean", flaggedLines: [] },
      ],
    });
  });
});
