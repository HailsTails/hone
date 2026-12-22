import { describe, expect, it } from "vitest";

import { LAYERS_OBJECT_FORM } from "./layers-object-form.ts";

describe("LAYERS_OBJECT_FORM.read", () => {
  it("reads layers in their earlier object form, keeping the rest of the document", () => {
    const document = { version: 2, layers: { domain: ["src/domain"], adapters: ["src/adapters"] } };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({
      kind: "object-form",
      layers: { domain: ["src/domain"], adapters: ["src/adapters"] },
      entries: [
        ["version", 2],
        ["layers", { domain: ["src/domain"], adapters: ["src/adapters"] }],
      ],
    });
  });

  it("reads the document's entries in the file's own key order", () => {
    const document = { checks: {}, version: 2, layers: { domain: ["src/domain"] } };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({
      kind: "object-form",
      layers: { domain: ["src/domain"] },
      entries: [
        ["checks", {}],
        ["version", 2],
        ["layers", { domain: ["src/domain"] }],
      ],
    });
  });

  it.each([
    { name: "a layer declared with no folders", layers: { domain: [] } },
    { name: "an empty object", layers: {} },
  ])("reads $name as the object form", ({ layers }) => {
    const document = { layers };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({ kind: "object-form", layers, entries: [["layers", layers]] });
  });

  it.each([
    { name: "layers as an ordered list", document: { version: 2, layers: [] } },
    { name: "no layers", document: { version: 2 } },
    { name: "a document that is not an object", document: "text" },
  ])("reads $name as not the object form", ({ document }) => {
    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({ kind: "not-object-form" });
  });

  it("refuses an object form giving one folder as text", () => {
    const document = { version: 2, layers: { domain: "src/domain" } };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({
      kind: "malformed",
      fields: [
        {
          kind: "field-refused",
          path: ["layers", "domain"],
          refusal: { kind: "wrong-type", type: "array" },
        },
      ],
    });
  });

  it("refuses an object form naming a layer it never held", () => {
    const document = { version: 2, layers: { infrastructure: ["src/infrastructure"] } };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({
      kind: "malformed",
      fields: [
        {
          kind: "field-refused",
          path: ["layers", "infrastructure"],
          refusal: { kind: "key-not-allowed" },
        },
      ],
    });
  });
});

describe("LAYERS_OBJECT_FORM.write", () => {
  it("puts the listed layers in place of the object form, where the key stood", () => {
    const entries = [
      ["version", 2],
      ["layers", { domain: ["src/domain"] }],
      ["forfeiture", "elsewhere"],
    ] as const;

    const written = LAYERS_OBJECT_FORM.write({
      entries,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });

    expect(written).toEqual([
      ["version", 2],
      ["layers", [{ name: "domain", role: "domain", folders: ["src/domain"] }]],
      ["forfeiture", "elsewhere"],
    ]);
  });

  it("drops the key when no layer was listed, keeping the order of the rest", () => {
    const entries = [
      ["version", 2],
      ["layers", {}],
      ["forfeiture", "this-run"],
      ["checks", {}],
    ] as const;

    const written = LAYERS_OBJECT_FORM.write({ entries, layers: [] });

    expect(written).toEqual([
      ["version", 2],
      ["forfeiture", "this-run"],
      ["checks", {}],
    ]);
  });
});
