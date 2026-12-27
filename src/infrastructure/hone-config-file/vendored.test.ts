import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import {
  mapSettingsTextToVendored,
  mapVendoredToFaults,
  vendoredSinceBaseWireSchema,
  vendoredWireSchema,
} from "./vendored.ts";

describe("vendoredWireSchema", () => {
  it.each([
    { name: "no entries", wire: [], path: [], refusal: { kind: "list-too-short", minimum: 1 } },
    {
      name: "the whole repository",
      wire: [{ folder: ".", outsideParty: "acme", version: "2.1.0" }],
      path: [0, "folder"],
      refusal: { kind: "text-misformed", form: "repo-path" },
    },
    {
      name: "a folder that is a glob",
      wire: [{ folder: "vendor/*", outsideParty: "acme", version: "2.1.0" }],
      path: [0, "folder"],
      refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
    },
    {
      name: "an entry that names no owner",
      wire: [{ folder: "vendor/sdk", outsideParty: "", version: "2.1.0" }],
      path: [0, "outsideParty"],
      refusal: { kind: "text-too-short", minimum: 1 },
    },
    {
      name: "an entry with no version",
      wire: [{ folder: "vendor/sdk", outsideParty: "acme" }],
      path: [0, "version"],
      refusal: { kind: "missing" },
    },
    {
      name: "an entry whose version is empty",
      wire: [{ folder: "vendor/sdk", outsideParty: "acme", version: "" }],
      path: [0, "version"],
      refusal: { kind: "text-too-short", minimum: 1 },
    },
    {
      name: "an entry with a key it does not know",
      wire: [{ folder: "vendor/sdk", outsideParty: "acme", version: "2.1.0", owner: "acme" }],
      path: [0, "owner"],
      refusal: { kind: "key-not-allowed" },
    },
  ])("refuses $name", ({ wire, path, refusal }) => {
    const read = readDocumentFields({ schema: vendoredWireSchema, document: wire });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
  });
});

describe("vendoredSinceBaseWireSchema", () => {
  it.each([
    { name: "no entries", wire: [], path: [], refusal: { kind: "list-too-short", minimum: 1 } },
    {
      name: "an entry that does not say the version at the base",
      wire: [{ folder: "vendor/sdk", outsideParty: "acme", version: "2.1.0" }],
      path: [0, "versionAtBase"],
      refusal: { kind: "missing" },
    },
    {
      name: "an entry whose version at the base is empty",
      wire: [{ folder: "vendor/sdk", outsideParty: "acme", version: "2.1.0", versionAtBase: "" }],
      path: [0, "versionAtBase"],
      refusal: { kind: "text-too-short", minimum: 1 },
    },
  ])("refuses $name", ({ wire, path, refusal }) => {
    const read = readDocumentFields({ schema: vendoredSinceBaseWireSchema, document: wire });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
  });
});

describe("mapVendoredToFaults", () => {
  it("finds a folder listed in two entries, and no folder inside another", () => {
    const vendored = vendoredWireSchema.parse([
      { folder: "vendor", outsideParty: "acme", version: "2.1.0" },
      { folder: "vendor/sdk", outsideParty: "sdk", version: "1.0.0" },
      { folder: "vendor", outsideParty: "acme", version: "2.2.0" },
    ]);

    const faults = mapVendoredToFaults(vendored);

    expect(faults).toEqual([{ kind: "vendored-folder-listed-twice", folder: "vendor" }]);
  });
});

describe("mapSettingsTextToVendored", () => {
  it("reads the vendored folders of a settings text", () => {
    const vendored = mapSettingsTextToVendored({
      text: `{ "checks": {}, "vendored": [{ "folder": "vendor/sdk", "outsideParty": "acme", "version": "2.1.0" }] }`,
    });

    expect(vendored).toEqual([{ folder: "vendor/sdk", outsideParty: "acme", version: "2.1.0" }]);
  });

  it.each([
    { settings: "text that isn't JSON", text: "{" },
    { settings: "a document with no vendored key", text: `{ "checks": {} }` },
    { settings: "a refused vendored entry", text: `{ "vendored": [{ "folder": "vendor/sdk" }] }` },
  ])("reads no vendored folder from $settings", ({ text }) => {
    const vendored = mapSettingsTextToVendored({ text });

    expect(vendored).toEqual([]);
  });
});
