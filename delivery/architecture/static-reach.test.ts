import { describe, expect, it } from "vitest";

import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import type { SourceImports } from "./source-imports.ts";
import { mapEntryToStaticReach } from "./static-reach.ts";

describe("mapEntryToStaticReach", () => {
  it("follows the value imports of each file reached from the entry, once, and lists the outside packages they load", () => {
    const sources: readonly SourceImports[] = [
      {
        file: "src/entry.ts",
        imports: [
          { specifier: "./build.ts", form: "value" },
          { specifier: "./types.ts", form: "type-only" },
          { specifier: "./lazy.ts", form: "dynamic" },
          { specifier: "zod", form: "value" },
        ],
      },
      {
        file: "src/build.ts",
        imports: [
          { specifier: "./entry.ts", form: "value" },
          { specifier: "eslint", form: "value" },
          { specifier: "zod", form: "value" },
        ],
      },
      {
        file: "src/types.ts",
        imports: [{ specifier: "typescript", form: "value" }],
      },
      {
        file: "src/lazy.ts",
        imports: [{ specifier: "@typescript-eslint/parser", form: "value" }],
      },
    ];
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

    const reach = mapEntryToStaticReach({ sources, entry: "src/entry.ts", path });

    expect(reach).toEqual({ files: ["src/entry.ts", "src/build.ts"], outside: ["zod", "eslint"] });
  });
});
