import { describe, expect, it } from "vitest";

import { LAYERS_OBJECT_FORM, objectFormLayersSchema } from "./layers-object-form.ts";

describe("objectFormLayersSchema", () => {
  it.each([
    { name: "the earlier object form", layers: { domain: ["src/domain"] }, objectForm: true },
    { name: "a layer declared with no folders", layers: { domain: [] }, objectForm: true },
    { name: "an empty object", layers: {}, objectForm: true },
    { name: "the ordered list", layers: [], objectForm: false },
    { name: "an object naming another layer", layers: { domian: ["src"] }, objectForm: false },
    { name: "a layer given one folder as text", layers: { domain: "src" }, objectForm: false },
  ])("reads $name as object form: $objectForm", ({ layers, objectForm }) => {
    const parsed = objectFormLayersSchema.safeParse(layers);

    expect(parsed.success).toBe(objectForm);
  });
});

describe("LAYERS_OBJECT_FORM.read", () => {
  it("reads layers in their earlier object form, keeping the rest of the document", () => {
    const document = { version: 2, layers: { domain: ["src/domain"], adapters: ["src/adapters"] } };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({
      kind: "object-form",
      layers: { domain: ["src/domain"], adapters: ["src/adapters"] },
      document: { version: 2, layers: { domain: ["src/domain"], adapters: ["src/adapters"] } },
    });
  });

  it.each([
    { name: "layers as an ordered list", document: { version: 2, layers: [] } },
    { name: "no layers", document: { version: 2 } },
    { name: "a document that is not an object", document: "text" },
  ])("reads $name as not the object form", ({ document }) => {
    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({ kind: "not-object-form" });
  });

  it("refuses an object form naming a layer it never held", () => {
    const document = { version: 2, layers: { infrastructure: ["src/infrastructure"] } };

    const reading = LAYERS_OBJECT_FORM.read(document);

    expect(reading).toEqual({
      kind: "malformed",
      detail: '✖ Unrecognized key: "infrastructure"',
    });
  });
});

describe("LAYERS_OBJECT_FORM.write", () => {
  it("puts the listed layers in place of the object form", () => {
    const document = { version: 2, layers: { domain: ["src/domain"] }, forfeiture: "elsewhere" };

    const written = LAYERS_OBJECT_FORM.write({
      document,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });

    expect(written).toEqual({
      version: 2,
      forfeiture: "elsewhere",
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });
  });

  it("drops the key when no layer was listed", () => {
    const document = { version: 2, layers: {} };

    const written = LAYERS_OBJECT_FORM.write({ document, layers: [] });

    expect(written).toEqual({ version: 2 });
  });
});
