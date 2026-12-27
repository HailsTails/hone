import { describe, expect, it } from "vitest";

import { readDependencySections, readManifestField } from "./manifest-reading.ts";

describe("readDependencySections", () => {
  it("reads the peers and the development pins a manifest declares", () => {
    const sections = readDependencySections({
      manifestText:
        '{ "name": "core", "peerDependencies": { "eslint": "^9.0.0" }, "devDependencies": { "jiti": "2.7.0" } }',
    });

    expect(sections).toEqual({
      outcome: "ok",
      value: { peerDependencies: { eslint: "^9.0.0" }, devDependencies: { jiti: "2.7.0" } },
    });
  });

  it("fails naming each section it cannot read, down to the pin", () => {
    const sections = readDependencySections({
      manifestText: '{ "devDependencies": { "jiti": 2 } }',
    });

    expect(sections).toEqual({
      outcome: "failed",
      error: { kind: "pin-sections-unread", fields: ["peerDependencies", "devDependencies.jiti"] },
    });
  });

  it("fails with the parser's text on a manifest that is not JSON", () => {
    const sections = readDependencySections({ manifestText: "{" });

    expect(sections).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "json", text: expect.any(String) },
    });
  });
});

describe("readManifestField", () => {
  it("reads the named field", () => {
    const field = readManifestField({
      manifestText: '{ "name": "core", "version": "4.4.3" }',
      field: "version",
    });

    expect(field).toEqual({ outcome: "ok", value: "4.4.3" });
  });

  it("fails on a field that is missing, empty or not text, and on a manifest that is no object", () => {
    const fields = [
      readManifestField({ manifestText: '{ "name": "core" }', field: "version" }),
      readManifestField({ manifestText: '{ "version": "" }', field: "version" }),
      readManifestField({ manifestText: '{ "version": 4 }', field: "version" }),
      readManifestField({ manifestText: "[]", field: "version" }),
    ];

    expect(fields).toEqual([
      { outcome: "failed", error: { kind: "field-unnamed" } },
      { outcome: "failed", error: { kind: "field-unnamed" } },
      { outcome: "failed", error: { kind: "field-unnamed" } },
      { outcome: "failed", error: { kind: "field-unnamed" } },
    ]);
  });

  it("fails with the parser's text on a manifest that is not JSON", () => {
    const field = readManifestField({ manifestText: "{", field: "version" });

    expect(field).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "json", text: expect.any(String) },
    });
  });
});
