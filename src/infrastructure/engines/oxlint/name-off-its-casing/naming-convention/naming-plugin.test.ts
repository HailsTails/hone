import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { runOxlint } from "../../runner/toolchain/oxlint-port.ts";
import { readOxlintToolchain } from "../../runner/toolchain/oxlint-toolchain.ts";
import { reusedTypescriptEslintRules } from "../../runner/toolchain/reused-typescript-eslint-rules.ts";
import plugin from "./naming-plugin.ts";

describe("Oxlint naming convention adapter", () => {
  it("carries typescript-eslint's reused naming rule's meta", () => {
    const reused = reusedTypescriptEslintRules.rules["naming-convention"];

    const rule = plugin.rules["naming-convention"];

    expect(rule.meta).toBe(reused.meta);
  });

  it("executes syntax-only naming selectors without TypeScript parser services", async () => {
    const toolchain = readOxlintToolchain({ folder: import.meta.dirname, peerFolders: [] });
    assert(toolchain.outcome === "ok");

    const sites = await runOxlint({
      cli: toolchain.value,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [
        {
          kind: "plugin",
          namespace: "hone-naming",
          id: "hone-naming/naming-convention",
          module: `${import.meta.dirname}/naming-plugin.ts`,
          options: [{ selector: "variable", format: ["camelCase"] }],
        },
      ],
      sources: [{ fileName: "src/cache.ts", source: "const Cached_Value = 1;" }],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [{ rule: "hone-naming/naming-convention", index: 0, line: 1, column: 7 }],
    });
  });

  it("runs the same reused naming rule under the name-ending key", async () => {
    const toolchain = readOxlintToolchain({ folder: import.meta.dirname, peerFolders: [] });
    assert(toolchain.outcome === "ok");

    const sites = await runOxlint({
      cli: toolchain.value,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [
        {
          kind: "plugin",
          namespace: "hone-naming",
          id: "hone-naming/name-ending",
          module: `${import.meta.dirname}/naming-plugin.ts`,
          options: [
            {
              selector: "variable",
              format: null,
              custom: { regex: "[a-z0-9](?:Of)$", match: false },
            },
          ],
        },
      ],
      sources: [{ fileName: "src/total.ts", source: "export const totalOf = 1;" }],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [{ rule: "hone-naming/name-ending", index: 0, line: 1, column: 14 }],
    });
  });
});
