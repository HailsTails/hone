import { describe, expect, it } from "vitest";

import { FILE_CASINGS, IDENTIFIER_CASINGS } from "../../domain/settings/casing.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";
import { casingWireSchema, mapCasingToFaults } from "./casing.ts";

describe("casingWireSchema", () => {
  it("reads each entry as written, with the repository root among the folders", () => {
    const wire = [
      { folders: ["."], files: ["snake_case"] },
      { folders: ["apps/web", "apps/admin"], identifiers: { constant: ["camelCase"] } },
    ];

    const casing = casingWireSchema.parse(wire);

    expect(casing).toEqual(wire);
  });

  it.each([
    { name: "no entries", wire: [], path: [], refusal: { kind: "list-too-short", minimum: 1 } },
    {
      name: "an entry with no folders",
      wire: [{ folders: [], files: ["camelCase"] }],
      path: [0, "folders"],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "a folder that is a glob",
      wire: [{ folders: ["apps/*"], files: ["camelCase"] }],
      path: [0, "folders", 0],
      refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
    },
    {
      name: "a folder outside the repository",
      wire: [{ folders: ["../web"], files: ["camelCase"] }],
      path: [0, "folders", 0],
      refusal: { kind: "text-misformed", form: "repo-path" },
    },
    {
      name: "no casing for file names",
      wire: [{ folders: ["web"], files: [] }],
      path: [0, "files"],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "no casing for a kind of identifier",
      wire: [{ folders: ["web"], identifiers: { type: [] } }],
      path: [0, "identifiers", "type"],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "a kind of identifier the check does not tell apart",
      wire: [{ folders: ["web"], identifiers: { hook: ["camelCase"] } }],
      path: [0, "identifiers", "hook"],
      refusal: { kind: "key-not-allowed" },
    },
    {
      name: "a key that is neither files nor identifiers",
      wire: [{ folders: ["web"], files: ["camelCase"], file: ["camelCase"] }],
      path: [0, "file"],
      refusal: { kind: "key-not-allowed" },
    },
  ])("refuses $name", ({ wire, path, refusal }) => {
    const read = readDocumentFields({ schema: casingWireSchema, document: wire });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
  });

  it.each([
    {
      reach: "file names",
      wire: [{ folders: ["web"], files: ["any"] }],
      path: [0, "files", 0],
      allowed: FILE_CASINGS,
    },
    {
      reach: "identifiers",
      wire: [{ folders: ["web"], identifiers: { type: ["any"] } }],
      path: [0, "identifiers", "type", 0],
      allowed: IDENTIFIER_CASINGS,
    },
  ])("refuses a casing that would accept any name, for $reach", ({ wire, path, allowed }) => {
    const read = readDocumentFields({ schema: casingWireSchema, document: wire });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal: { kind: "value-not-allowed", allowed } }],
    });
  });
});

describe("mapCasingToFaults", () => {
  it("finds none in entries that each choose a casing for their own folders", () => {
    const casing = casingWireSchema.parse([
      { folders: ["."], files: ["snake_case"] },
      { folders: ["web"], identifiers: { constant: ["camelCase"] } },
    ]);

    const faults = mapCasingToFaults(casing);

    expect(faults).toEqual([]);
  });

  it.each([
    {
      name: "one folder in two entries",
      wire: [
        { folders: ["web"], files: ["camelCase"] },
        { folders: ["server", "web"], files: ["kebab-case"] },
      ],
      faults: [{ kind: "casing-folder-listed-twice", folder: "web" }],
    },
    {
      name: "an entry that chooses nothing, after one that chooses",
      wire: [{ folders: ["server"], files: ["camelCase"] }, { folders: ["web", "."] }],
      faults: [{ kind: "casing-unchosen", folders: ["web", "."] }],
    },
    {
      name: "an entry whose identifiers name no kind",
      wire: [{ folders: ["web"], identifiers: {} }],
      faults: [{ kind: "casing-unchosen", folders: ["web"] }],
    },
  ])("finds $name", ({ wire, faults }) => {
    const casing = casingWireSchema.parse(wire);

    const found = mapCasingToFaults(casing);

    expect(found).toEqual(faults);
  });
});
