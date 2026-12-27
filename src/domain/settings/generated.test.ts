import { describe, expect, it } from "vitest";

import type { GeneratedFiles } from "./conventions.ts";
import {
  createGeneratedReaders,
  mapFileToGeneratedFiles,
  mapPairToGeneratedScope,
} from "./generated.ts";

describe("mapFileToGeneratedFiles", () => {
  it("names the entry whose glob holds the file", () => {
    const openapi: GeneratedFiles = { files: ["src/generated/**"], outsideParty: "openapi" };

    const owner = mapFileToGeneratedFiles({
      generated: [openapi],
      file: "src/generated/client.ts",
    });

    expect(owner).toBe(openapi);
  });

  it("names no entry when no glob holds the file", () => {
    const openapi: GeneratedFiles = { files: ["src/generated/**"], outsideParty: "openapi" };

    const owner = mapFileToGeneratedFiles({ generated: [openapi], file: "src/domain/order.ts" });

    expect(owner).toBeUndefined();
  });

  it("names the first entry holding the file", () => {
    const openapi: GeneratedFiles = {
      files: ["src/domain/x.ts", "src/api/**"],
      outsideParty: "openapi",
    };
    const graphql: GeneratedFiles = { files: ["src/api/**"], outsideParty: "graphql" };

    const owner = mapFileToGeneratedFiles({
      generated: [openapi, graphql],
      file: "src/api/schema.ts",
    });

    expect(owner).toBe(openapi);
  });
});

describe("createGeneratedReaders", () => {
  it("names the checks that list the generated convention", () => {
    const checks = [
      { address: "prose-in-code#comment-prose", conventions: ["generated"] },
      { address: "inner-layer-imports-outer#layer-directions", conventions: ["layers"] },
      { address: "loop-keyword#loop-statement" },
    ] as const;

    const readers = createGeneratedReaders({ checks });

    expect(readers).toEqual(new Set(["prose-in-code#comment-prose"]));
  });
});

describe("mapPairToGeneratedScope", () => {
  it.each([
    { check: "prose-in-code#comment-prose", file: "src/generated/client.ts", scope: "generated" },
    { check: "prose-in-code#comment-prose", file: "src/order.ts", scope: "authored" },
    { check: "loop-keyword#loop-statement", file: "src/generated/client.ts", scope: "authored" },
  ] as const)("scopes $check at $file as $scope", ({ check, file, scope }) => {
    const generated: readonly GeneratedFiles[] = [
      { files: ["src/generated"], outsideParty: "openapi" },
    ];

    const scoped = mapPairToGeneratedScope({
      readers: new Set(["prose-in-code#comment-prose"]),
      generated,
      check,
      file,
    });

    expect(scoped).toBe(scope);
  });
});
