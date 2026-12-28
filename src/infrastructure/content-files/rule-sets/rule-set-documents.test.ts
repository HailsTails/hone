import { assert, describe, expect, it } from "vitest";

import { CHECK_SETTING_KINDS } from "../../../domain/rule-set/authored-rule-set-types.ts";
import { readDocumentFields } from "../document-fields.ts";
import {
  anchorKindSchema,
  checkSettingDeclarationsSchema,
  mapDocumentToLayersFaults,
  mapSettingDeclarationsToRefusedFields,
  sourceCaseSchema,
} from "./rule-set-documents.ts";

describe("anchorKindSchema", () => {
  it.each([{ kind: "keyword", keyword: "class" }, { kind: "file" }])(
    "reads the anchor %j",
    (anchor) => {
      const parsed = anchorKindSchema.safeParse(anchor);

      expect(parsed).toEqual({ success: true, data: anchor });
    },
  );
});

describe("sourceCaseSchema", () => {
  it("refuses an example whose vendored folder does not say its version at the base", () => {
    const read = readDocumentFields({
      schema: sourceCaseSchema,
      document: {
        name: "an edit at the same version",
        fileName: "vendor/acme/client.ts",
        source: "export const retries = 5;",
        expectedLines: [1],
        vendored: [{ folder: "vendor/acme", outsideParty: "acme", version: "2.1.0" }],
      },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["vendored", 0, "versionAtBase"],
          refusal: { kind: "missing" },
        },
      ],
    });
  });
});

describe("mapDocumentToLayersFaults", () => {
  it.each([
    { name: "a document that is no object", document: 7 },
    { name: "lists of another type", document: { flag: "none", allow: {} } },
    { name: "a case whose layers do not read", document: { flag: [{ name: "a", layers: 7 }] } },
  ])("finds no fault in $name", ({ document }) => {
    const faults = mapDocumentToLayersFaults({ document });

    expect(faults).toEqual([]);
  });

  it("finds a readable case's repeated layer beside a case that does not read", () => {
    const layers = [
      { name: "app", role: "application", folders: ["src/app"] },
      { name: "app", role: "application", folders: ["src/use"] },
    ];
    const document = { flag: [7, { name: "readable", layers }] };

    const faults = mapDocumentToLayersFaults({ document });

    expect(faults).toEqual([
      {
        kind: "case-layers-refused",
        sourceCase: "readable",
        fault: { kind: "layer-named-twice", layer: "app" },
      },
    ]);
  });
});

describe("checkSettingDeclarationsSchema", () => {
  it("reads each declared setting with its default and choices", () => {
    const declared = { severity: { default: "error", choices: ["error", "warn"] } };

    const parsed = checkSettingDeclarationsSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: declared });
  });

  it.each(CHECK_SETTING_KINDS)("reads a setting declared as a %s", (kind) => {
    const declared = { owners: { kind, default: [] } };

    const parsed = checkSettingDeclarationsSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: declared });
  });

  it("refuses a setting declared as a kind Hone does not name", () => {
    const declared = { owners: { kind: "number-list", default: [] } };

    const parsed = checkSettingDeclarationsSchema.safeParse(declared);

    assert(!parsed.success);
    expect(parsed.error.issues).toEqual([
      {
        code: "invalid_value",
        values: CHECK_SETTING_KINDS,
        path: ["owners", "kind"],
        message: expect.any(String),
      },
    ]);
  });

  it.each(["kind", "choices"])("refuses an explicit undefined for %s", (field) => {
    const declared = { owners: { default: [], [field]: undefined } };

    const parsed = checkSettingDeclarationsSchema.safeParse(declared);

    expect(parsed.success).toBe(false);
  });

  it("reads no settings as none declared", () => {
    const declared = undefined;

    const parsed = checkSettingDeclarationsSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: {} });
  });
});

describe("mapSettingDeclarationsToRefusedFields", () => {
  it("refuses nothing in declarations whose defaults are among their choices", () => {
    const declarations = checkSettingDeclarationsSchema.parse({
      severity: { default: "error", choices: ["error", "warn"] },
      owners: { kind: "text-list", default: [] },
    });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["checkSettings"],
      declarations,
    });

    expect(refused).toEqual([]);
  });

  it("refuses a setting named for the check's editions", () => {
    const declarations = checkSettingDeclarationsSchema.parse({ edition: { default: "1" } });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["checkSettings"],
      declarations,
    });

    expect(refused).toEqual([
      {
        kind: "field-refused",
        path: ["checkSettings", "edition"],
        refusal: { kind: "setting-reserved-for-editions" },
      },
    ]);
  });

  it("refuses each choice unlike its default's kind, at its own place", () => {
    const declarations = checkSettingDeclarationsSchema.parse({
      severity: { default: "error", choices: ["error", 2, true] },
    });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["checks", 1, "checkSettings"],
      declarations,
    });

    expect(refused).toEqual([
      {
        kind: "field-refused",
        path: ["checks", 1, "checkSettings", "severity", "choices", 1],
        refusal: { kind: "kind-unlike-default", expected: "string" },
      },
      {
        kind: "field-refused",
        path: ["checks", 1, "checkSettings", "severity", "choices", 2],
        refusal: { kind: "kind-unlike-default", expected: "string" },
      },
    ]);
  });

  it("refuses a default that is none of its choices", () => {
    const declarations = checkSettingDeclarationsSchema.parse({
      severity: { default: "error", choices: ["warn"] },
    });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["checkSettings"],
      declarations,
    });

    expect(refused).toEqual([
      {
        kind: "field-refused",
        path: ["checkSettings", "severity", "default"],
        refusal: { kind: "default-not-a-choice" },
      },
    ]);
  });

  it("refuses the reserved name, an unlike choice and an unchosen default together", () => {
    const declarations = checkSettingDeclarationsSchema.parse({
      edition: { default: "1" },
      severity: { default: "error", choices: [2] },
    });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["checkSettings"],
      declarations,
    });

    expect(refused).toEqual([
      {
        kind: "field-refused",
        path: ["checkSettings", "edition"],
        refusal: { kind: "setting-reserved-for-editions" },
      },
      {
        kind: "field-refused",
        path: ["checkSettings", "severity", "choices", 0],
        refusal: { kind: "kind-unlike-default", expected: "string" },
      },
      {
        kind: "field-refused",
        path: ["checkSettings", "severity", "default"],
        refusal: { kind: "default-not-a-choice" },
      },
    ]);
  });
});
