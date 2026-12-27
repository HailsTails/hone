import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../../../content-files/document-fields.ts";
import { pluginModulePathSchema, pluginNamespaceSchema } from "./plugin-source-schema.ts";

describe("pluginNamespaceSchema", () => {
  it("reads a namespace that is a catalogue name", () => {
    const parsed = pluginNamespaceSchema.safeParse("acme-loops");

    expect(parsed).toEqual({ success: true, data: "acme-loops" });
  });

  it("refuses a namespace that is no catalogue name", () => {
    const read = readDocumentFields({ schema: pluginNamespaceSchema, document: "Acme Loops" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "catalogue-name" },
        },
      ],
    });
  });
});

describe("pluginModulePathSchema", () => {
  it.each(["plugin.ts", "loops/plugin.js"])("reads the module %s inside its piece", (module) => {
    const parsed = pluginModulePathSchema.safeParse(module);

    expect(parsed).toEqual({ success: true, data: module });
  });

  it.each(["../plugin.ts", "/install/plugin.ts", "loops/plugin.mjs", "loops/plugin"])(
    "refuses %s, which is no module inside its piece",
    (module) => {
      const read = readDocumentFields({ schema: pluginModulePathSchema, document: module });

      expect(read).toEqual({
        outcome: "failed",
        error: [
          {
            kind: "field-refused",
            path: [],
            refusal: { kind: "text-misformed", form: "piece-module" },
          },
        ],
      });
    },
  );
});
