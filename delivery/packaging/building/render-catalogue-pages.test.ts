import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { renderCataloguePages } from "./render-catalogue-pages.ts";

describe("renderCataloguePages", () => {
  it("renders the catalogue pages from the copied files, reading nothing when no item names an engine", () => {
    const read = vi.fn<FileTextPort["read"]>();

    const pages = renderCataloguePages({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read,
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      packageRoot: "/package",
      copied: [
        {
          path: "src/infrastructure/disciplines-file/version-one-names.json",
          text: '{ "version": 1, "clauses": [], "recordKinds": {} }',
        },
      ],
    });

    expect({ pages, read: read.mock.calls }).toEqual({
      pages: {
        outcome: "ok",
        value: [
          { path: "rules/principles.md", text: "# Principles\n" },
          { path: "rules/rules.md", text: "# Rules\n" },
          { path: "rules/cases.md", text: "# Cases\n" },
          { path: "rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" },
          { path: "rules/typescript/symptoms.md", text: "# Symptoms in TypeScript\n" },
          { path: "rules/typescript/checks.md", text: "# Checks in TypeScript\n" },
        ],
      },
      read: [],
    });
  });

  it("fails naming a package root it cannot resolve", () => {
    const pages = renderCataloguePages({
      ports: {
        path: {
          ...createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
          resolve: () => ({
            outcome: "failed",
            error: { kind: "working-directory-unusable", path: "/package" },
          }),
        },
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      packageRoot: "/package",
      copied: [],
    });

    expect(pages).toEqual({ outcome: "failed", error: "FAIL: resolve the package root: /package" });
  });

  it("fails naming the copied file the pages cannot be rendered from", () => {
    const pages = renderCataloguePages({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi.fn<FileTextPort["read"]>(),
          exists: vi.fn<FileTextPort["exists"]>(),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      packageRoot: "/package",
      copied: [],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error:
        "FAIL: render the catalogue pages: src/infrastructure/disciplines-file/version-one-names.json is not among the files",
    });
  });

  it("reads each check's piece declaration at the resolved package root and names its engine on the checks page", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
      outcome: "ok",
      value: '{ "version": 2, "anchor": { "kind": "file" }, "settings": {} }',
    });

    const pages = renderCataloguePages({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read,
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("present")
            .mockReturnValue("absent"),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      packageRoot: "/package",
      copied: [
        {
          path: "src/infrastructure/disciplines-file/version-one-names.json",
          text: '{ "version": 1, "clauses": [], "recordKinds": {} }',
        },
        {
          path: "rules/principles/one-place-decides.md",
          text: "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
        },
        {
          path: "rules/cases/does-one-job.md",
          text: '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
        },
        {
          path: "rules/typescript/symptoms/ambient-randomness.md",
          text: '# Ambient randomness\n\n```json\n{ "group": "World", "seen": "A call.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
        },
        {
          path: "rules/typescript/symptoms/ambient-randomness/random-call.md",
          text: "# random-call\n\n```json\n{}\n```\n",
        },
      ],
    });

    expect({ pages, read: read.mock.calls }).toEqual({
      pages: {
        outcome: "ok",
        value: [
          {
            path: "rules/principles.md",
            text: "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
          },
          { path: "rules/rules.md", text: "# Rules\n" },
          {
            path: "rules/cases.md",
            text: "# Cases\n\n## One place decides\n\n| Case | Owes | What to do |\n|---|---|---|\n| Does one job | One place decides |  |\n",
          },
          { path: "rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" },
          {
            path: "rules/typescript/symptoms.md",
            text: "# Symptoms in TypeScript\n\n## World\n\n### Ambient randomness\n\n- **Seen:** A call.\n- **May indicate:** Does one job → One place decides.\n- **Breach usually sits:** in the unit.\n- **Seen by:** syntax.\n- **Check today:** reuse.\n- **Checks:** [random-call](symptoms/ambient-randomness/random-call.md).\n",
          },
          {
            path: "rules/typescript/checks.md",
            text: "# Checks in TypeScript\n\n## Ambient randomness\n\n### random-call\n\n- **Engines:** `walker`\n",
          },
        ],
      },
      read: [
        [
          {
            path: "/package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json",
          },
        ],
      ],
    });
  });

  it("fails naming a malformed piece declaration the checks page cannot parse", () => {
    const pages = renderCataloguePages({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValue({ outcome: "ok", value: '{ "version": 2, "settings": {} }' }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      packageRoot: "/package",
      copied: [
        {
          path: "src/infrastructure/disciplines-file/version-one-names.json",
          text: '{ "version": 1, "clauses": [], "recordKinds": {} }',
        },
        {
          path: "rules/principles/one-place-decides.md",
          text: "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
        },
        {
          path: "rules/cases/does-one-job.md",
          text: '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
        },
        {
          path: "rules/typescript/symptoms/ambient-randomness.md",
          text: '# Ambient randomness\n\n```json\n{ "group": "World", "seen": "A call.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
        },
        {
          path: "rules/typescript/symptoms/ambient-randomness/random-call.md",
          text: "# random-call\n\n```json\n{}\n```\n",
        },
      ],
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: expect.stringMatching(
        /^FAIL: render the catalogue pages: load failure: file-malformed \/package\/src\/infrastructure\/engines\/walker\/ambient-randomness\/random-call\/piece\.json /,
      ),
    });
  });

  it("reads each check's piece declaration at the resolved package root and names the forms it gives on the checks page", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value:
        '{ "version": 2, "anchor": { "kind": "file" }, "settings": {}, "forms": { "a-let": { "symptom": "rebinding", "check": "test-body" } } }',
    });

    const pages = renderCataloguePages({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText: {
          read,
          exists: vi
            .fn<FileTextPort["exists"]>()
            .mockReturnValueOnce("present")
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("absent")
            .mockReturnValueOnce("present")
            .mockReturnValue("absent"),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      packageRoot: "/package",
      copied: [
        {
          path: "src/infrastructure/disciplines-file/version-one-names.json",
          text: '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["rebinding#test-body"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
        },
        {
          path: "rules/principles/one-place-decides.md",
          text: "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
        },
        {
          path: "rules/cases/does-one-job.md",
          text: '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
        },
        {
          path: "rules/typescript/symptoms/rebinding.md",
          text: '# Rebinding\n\n```json\n{ "group": "State", "seen": "A let.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
        },
        {
          path: "rules/typescript/symptoms/rebinding/test-body.md",
          text: "# test-body\n\n```json\n{}\n```\n",
        },
      ],
    });

    expect({ pages, read: read.mock.calls }).toEqual({
      pages: {
        outcome: "ok",
        value: [
          {
            path: "rules/principles.md",
            text: "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
          },
          { path: "rules/rules.md", text: "# Rules\n" },
          {
            path: "rules/cases.md",
            text: "# Cases\n\n## One place decides\n\n| Case | Owes | What to do |\n|---|---|---|\n| Does one job | One place decides |  |\n",
          },
          { path: "rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" },
          {
            path: "rules/typescript/symptoms.md",
            text: "# Symptoms in TypeScript\n\n## State\n\n### Rebinding\n\n- **Seen:** A let.\n- **May indicate:** Does one job → One place decides.\n- **Breach usually sits:** in the unit.\n- **Seen by:** syntax.\n- **Check today:** reuse.\n- **Checks:** [test-body](symptoms/rebinding/test-body.md).\n",
          },
          {
            path: "rules/typescript/checks.md",
            text: "# Checks in TypeScript\n\n## Rebinding\n\n### test-body\n\n- **Engines:** `walker`\n- **Forms:** `a-let`\n",
          },
        ],
      },
      read: [
        [{ path: "/package/src/infrastructure/engines/walker/rebinding/test-body/piece.json" }],
        [{ path: "/package/src/infrastructure/engines/walker/rebinding/test-body/piece.json" }],
      ],
    });
  });
});
