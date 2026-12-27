import { describe, expect, it } from "vitest";

import { moduleExtensionOf, moduleFileForm } from "./module-extension.ts";

describe("moduleExtensionOf", () => {
  it("is .js for a module of a built install", () => {
    const extension = moduleExtensionOf({
      moduleUrl: "file:///project/node_modules/core/chunks/shared-ab12.js",
    });

    expect(extension).toBe(".js");
  });

  it("is .ts for a module run from source", () => {
    const extension = moduleExtensionOf({
      moduleUrl: "file:///repo/tools/hone/src/infrastructure/node/modules/install-layout.ts",
    });

    expect(extension).toBe(".ts");
  });
});

describe("moduleFileForm", () => {
  it.each(["piece.ts", "rules/class-authoring.js"])("is a module file for %j", (text) => {
    const form = moduleFileForm({ text });

    expect(form).toBe("module-file");
  });

  it.each(["piece.mjs", "piece.cjs", "piece", "piece.json"])(
    "is not a module file for %j",
    (text) => {
      const form = moduleFileForm({ text });

      expect(form).toBe("not-module-file");
    },
  );
});
