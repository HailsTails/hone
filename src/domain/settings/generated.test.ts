import { describe, expect, it } from "vitest";

import type { GeneratedFiles } from "./conventions.ts";
import {
  createGeneratedReaders,
  mapFileToGeneratedFiles,
  mapPairToGeneratedScope,
} from "./generated.ts";

describe("mapFileToGeneratedFiles", () => {
  it.each([
    { glob: "src/generated/**", file: "src/generated/api/client.ts" },
    { glob: "src/generated/**/*.ts", file: "src/generated/client.ts" },
    { glob: "src/generated/**/*.ts", file: "src/generated/api/v1/client.ts" },
    { glob: "src/generated/*.ts", file: "src/generated/client.ts" },
    { glob: "src/generated/client?.ts", file: "src/generated/client2.ts" },
    { glob: "src/gen.d/client.ts", file: "src/gen.d/client.ts" },
    { glob: "src/generated", file: "src/generated/api/client.ts" },
  ])("names the entry whose $glob holds $file", ({ glob, file }) => {
    const openapi: GeneratedFiles = { files: [glob], outsideParty: "openapi" };

    const owner = mapFileToGeneratedFiles({ generated: [openapi], file });

    expect(owner).toBe(openapi);
  });

  it.each([
    { glob: "src/generated/*.ts", file: "src/generated/api/client.ts" },
    { glob: "src/generated/client?.ts", file: "src/generated/client.ts" },
    { glob: "src/gen.d/client.ts", file: "src/genXd/client.ts" },
    { glob: "src/generated/**", file: "src/domain/order.ts" },
    { glob: "src/generated/*", file: "src/generated-old/client.ts" },
    { glob: "src/**/client.ts", file: "src/myclient.ts" },
    { glob: "src/generated?client.ts", file: "src/generated/client.ts" },
    { glob: "generated/**", file: "src/generated/x.ts" },
    { glob: "src/generated/*.ts", file: "src/generated/client.tsx" },
    { glob: "src/generated", file: "src/generated-old/client.ts" },
    { glob: "src/generated", file: "lib/src/generated/client.ts" },
    { glob: "src/generated/*", file: "src/generated/api/client.ts" },
    { glob: "src/generated/v?", file: "src/generated/v1/client.ts" },
  ])("names no entry when $glob does not hold $file", ({ glob, file }) => {
    const openapi: GeneratedFiles = { files: [glob], outsideParty: "openapi" };

    const owner = mapFileToGeneratedFiles({ generated: [openapi], file });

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
