import { describe, expect, it } from "vitest";

import { mapLayersToDocument, readLayersObjectForm } from "./layers-object-form.ts";

describe("readLayersObjectForm", () => {
  it("reads layers in their earlier object form", () => {
    const document = { version: 2, layers: { domain: ["src/domain"], adapters: ["src/adapters"] } };

    const reading = readLayersObjectForm({ document });

    expect(reading).toEqual({
      kind: "object-form",
      layers: { domain: ["src/domain"], adapters: ["src/adapters"] },
    });
  });

  it.each([
    { name: "a layer declared with no folders", layers: { domain: [] } },
    { name: "an empty object", layers: {} },
  ])("reads $name as the object form", ({ layers }) => {
    const document = { layers };

    const reading = readLayersObjectForm({ document });

    expect(reading).toEqual({ kind: "object-form", layers });
  });

  it.each([
    { name: "layers as an ordered list", document: { version: 2, layers: [] } },
    { name: "no layers", document: { version: 2 } },
    { name: "a document that is not an object", document: "text" },
  ])("reads $name as not the object form", ({ document }) => {
    const reading = readLayersObjectForm({ document });

    expect(reading).toEqual({ kind: "not-object-form" });
  });

  it("refuses an object form giving one folder as text", () => {
    const document = { version: 2, layers: { domain: "src/domain" } };

    const reading = readLayersObjectForm({ document });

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

    const reading = readLayersObjectForm({ document });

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

describe("mapLayersToDocument", () => {
  it("puts the listed layers in place of the object form, where the key stood", () => {
    const document = { version: 2, layers: { domain: ["src/domain"] }, forfeiture: "elsewhere" };

    const mapped = mapLayersToDocument({
      document,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
    });

    expect(mapped).toStrictEqual({
      version: 2,
      layers: [{ name: "domain", role: "domain", folders: ["src/domain"] }],
      forfeiture: "elsewhere",
    });
  });

  it("drops the key when no layer was listed", () => {
    const document = { version: 2, layers: {}, forfeiture: "this-run", checks: {} };

    const mapped = mapLayersToDocument({ document, layers: [] });

    expect(mapped).toStrictEqual({ version: 2, forfeiture: "this-run", checks: {} });
  });

  it("hands back a document that is not an object as it was", () => {
    const document = "text";

    const mapped = mapLayersToDocument({ document, layers: [] });

    expect(mapped).toBe("text");
  });
});
