import { describe, expect, it } from "vitest";

import { createDefaultTypeScriptDeclarationPort } from "./typescript-declaration-port.ts";

describe("the plugin type the eslint-plugin entry ships, type-checked in memory by the package build's own port", () => {
  it("is ESLint's own plugin type to a consumer, alone and under a namespace in a flat config", async () => {
    const emitted = await createDefaultTypeScriptDeclarationPort().emit({
      sourceRoot: `${import.meta.dirname}/../../..`,
      entryPoints: [
        "delivery/install-proof/consumer-proof/plugin-type/eslint-plugin-is-eslints.ts",
      ],
    });

    expect(emitted).toEqual({
      outcome: "ok",
      value: { diagnostics: [], declarations: expect.any(Array) },
    });
  });
});
