import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { runOxlint } from "../../runner/toolchain/oxlint-port.ts";
import { readOxlintToolchain } from "../../runner/toolchain/oxlint-toolchain.ts";
import extendedPlugin from "./extended-naming-plugin.ts";
import plugin from "./naming-plugin.ts";

describe("Oxlint extended naming convention adapter", () => {
  it("carries the naming adapter's meta", () => {
    const reused = plugin.rules["naming-convention"];
    assert.isDefined(reused);

    const rule = extendedPlugin.rules["naming-convention"];
    assert.isDefined(rule);

    expect(rule.meta).toBe(reused.meta);
  });

  it("flags the names typescript-eslint skips beside the ones it checks", async () => {
    const toolchain = readOxlintToolchain({
      folder: import.meta.dirname,
      peerFolders: [],
      typeNeed: "needs-no-types",
    });
    assert(toolchain.outcome === "ok");
    const rule = "hone-naming/naming-convention";
    const source =
      'import { cached as Cached_Value } from "./store.ts";\nconst Read_Value = Cached_Value;\ntry { Read_Value(); } catch (Thrown_Error) { Thrown_Error; }';

    const sites = await runOxlint({
      cli: toolchain.value,
      resolveFrom: absolutePathSchema.parse(import.meta.dirname),
      rules: [
        {
          kind: "plugin",
          namespace: "hone-naming",
          id: rule,
          module: `${import.meta.dirname}/extended-naming-plugin.ts`,
          options: [
            { selector: "variable", format: null, custom: { regex: "^[a-z]", match: true } },
            { selector: "parameter", format: null, custom: { regex: "^[a-z]", match: true } },
            {
              selector: "import",
              modifiers: ["default"],
              format: null,
              custom: { regex: "^[a-z]", match: true },
            },
          ],
        },
      ],
      sources: [{ fileName: "src/cache.ts", source }],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [
        { rule, index: 0, line: 1, column: 20, spanText: "Cached_Value" },
        { rule, index: 0, line: 2, column: 7, spanText: "Read_Value" },
        { rule, index: 0, line: 3, column: 30, spanText: "Thrown_Error" },
      ],
    });
  });
});
