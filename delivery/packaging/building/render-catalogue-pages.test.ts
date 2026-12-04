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
});
