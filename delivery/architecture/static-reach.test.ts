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
          { specifier: "./build.ts", kind: "import", form: "value", names: ["build"] },
          { specifier: "./types.ts", kind: "import", form: "type-only", names: ["Shape"] },
          { specifier: "./lazy.ts", kind: "load", form: "dynamic", names: [] },
          { specifier: "zod", kind: "import", form: "value", names: ["z"] },
        ],
      },
      {
        file: "src/build.ts",
        imports: [
          { specifier: "./entry.ts", kind: "import", form: "value", names: ["entry"] },
          { specifier: "eslint", kind: "import", form: "value", names: ["* as eslint"] },
          { specifier: "zod", kind: "import", form: "value", names: ["z"] },
        ],
      },
      {
        file: "src/types.ts",
        imports: [{ specifier: "typescript", kind: "import", form: "value", names: ["ts"] }],
      },
      {
        file: "src/lazy.ts",
        imports: [
          { specifier: "@typescript-eslint/parser", kind: "import", form: "value", names: ["p"] },
        ],
      },
    ];
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

    const reach = mapEntryToStaticReach({ sources, entry: "src/entry.ts", path });

    expect(reach).toEqual({ files: ["src/entry.ts", "src/build.ts"], outside: ["zod", "eslint"] });
  });
});
