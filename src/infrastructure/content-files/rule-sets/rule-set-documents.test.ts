import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import {
  anchorKindSchema,
  clauseSettingDeclarationsSchema,
  mapDocumentToLayersFaults,
  mapEntriesToCount,
  mapSettingDeclarationsToRefusedFields,
  readClauseCases,
  readVersionOneJson,
  readVersionOneJsonText,
} from "./rule-set-documents.ts";

describe("readVersionOneJsonText", () => {
  it("hands on the text it read beside the document it parsed", () => {
    const fileText = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{\r\n\t"version": 1\r\n}' }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const read = readVersionOneJsonText({ fileText, path: "/disciplines.json" });

    expect(read).toEqual({
      outcome: "ok",
      value: { text: '{\r\n\t"version": 1\r\n}', document: { version: 1 } },
    });
  });

  it("refuses a document of another version, as readVersionOneJson does", () => {
    const fileText = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const read = readVersionOneJsonText({ fileText, path: "/disciplines.json" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: "/disciplines.json", found: 2 },
    });
  });
});

describe("readVersionOneJson", () => {
  it("reads the JSON document at the path, asking for that path", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "version": 1, "id": "CD-14" }' });
    const fileText = { read, exists: vi.fn<FileTextPort["exists"]>() };

    const document = readVersionOneJson({ fileText, path: "/rules/CD-14/discipline.json" });

    expect({ document, asked: read.mock.calls }).toEqual({
      document: { outcome: "ok", value: { version: 1, id: "CD-14" } },
      asked: [[{ path: "/rules/CD-14/discipline.json" }]],
    });
  });

  it("reads a document that names no version", () => {
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "[1, 2]" }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/names.json" });

    expect(document).toEqual({ outcome: "ok", value: [1, 2] });
  });

  it("is file-unreadable with the path and the reason when the file cannot be read", () => {
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/piece.json", detail: "ENOENT" },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/piece.json" });

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/piece.json", detail: "ENOENT" },
    });
  });

  it("is file-malformed with the path when the text is not JSON", () => {
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{" }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/piece.json" });

    expect(document).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/piece.json",
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("is unsupported-version with the version it found for a version other than 1", () => {
    const fileText = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/piece.json" });

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: "/piece.json", found: 2 },
    });
  });
});

describe("mapEntriesToCount", () => {
  it.each([
    { entries: [], count: "empty" },
    { entries: ["one"], count: "some" },
  ])("counts $entries as $count", ({ entries, count }) => {
    const counted = mapEntriesToCount(entries);

    expect(counted).toBe(count);
  });
});

describe("anchorKindSchema", () => {
  it.each([{ kind: "keyword", keyword: "class" }, { kind: "file" }])(
    "reads the anchor %j",
    (anchor) => {
      const parsed = anchorKindSchema.safeParse(anchor);

      expect(parsed).toEqual({ success: true, data: anchor });
    },
  );
});

describe("readClauseCases", () => {
  it("reads a flag case naming its lines and an allow case naming none", () => {
    const cases = {
      flag: [{ name: "flagged", fileName: "a.ts", source: "class A {}", expectedLines: [1] }],
      allow: [{ name: "allowed", fileName: "b.ts", source: "const b = 1;", expectedLines: [] }],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({ outcome: "ok", value: cases });
  });

  it("reads an allow case that declares its file generated by an outside party", () => {
    const cases = {
      flag: [{ name: "flagged", fileName: "a.ts", source: "class A {}", expectedLines: [1] }],
      allow: [
        {
          name: "generated",
          fileName: "a.ts",
          source: "class A {}",
          expectedLines: [],
          generated: { outsideParty: "openapi-generator" },
        },
      ],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({ outcome: "ok", value: cases });
  });

  it("reads a flag case that brings files alongside its own", () => {
    const cases = {
      flag: [
        {
          name: "restated",
          fileName: "src/a.ts",
          source: "const a = /x/;",
          expectedLines: [1],
          alongside: [{ fileName: "src/b.ts", source: "const b = /x/;" }],
        },
      ],
      allow: [{ name: "allowed", fileName: "b.ts", source: "const b = 1;", expectedLines: [] }],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({ outcome: "ok", value: cases });
  });

  it("refuses a case that brings an empty list of files alongside", () => {
    const cases = {
      flag: [
        {
          name: "restated",
          fileName: "src/a.ts",
          source: "const a = /x/;",
          expectedLines: [1],
          alongside: [],
        },
      ],
      allow: [{ name: "allowed", fileName: "b.ts", source: "const b = 1;", expectedLines: [] }],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["flag", 0, "alongside"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
      ],
    });
  });

  it("refuses a generated case that names no outside party", () => {
    const cases = {
      flag: [{ name: "flagged", fileName: "a.ts", source: "class A {}", expectedLines: [1] }],
      allow: [
        {
          name: "generated",
          fileName: "a.ts",
          source: "class A {}",
          expectedLines: [],
          generated: { outsideParty: "" },
        },
      ],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["allow", 0, "generated", "outsideParty"],
          refusal: { kind: "text-too-short", minimum: 1 },
        },
      ],
    });
  });

  it.each([
    {
      name: "no case is flagged",
      refusal: { kind: "list-too-short", minimum: 1 },
      path: ["flag"],
      cases: {
        flag: [],
        allow: [{ name: "allowed", fileName: "b.ts", source: "", expectedLines: [] }],
      },
    },
    {
      name: "no case is allowed",
      refusal: { kind: "list-too-short", minimum: 1 },
      path: ["allow"],
      cases: {
        flag: [{ name: "flagged", fileName: "a.ts", source: "", expectedLines: [1] }],
        allow: [],
      },
    },
    {
      name: "a flag case names no line",
      refusal: { kind: "list-too-short", minimum: 1 },
      path: ["flag", 0, "expectedLines"],
      cases: {
        flag: [{ name: "flagged", fileName: "a.ts", source: "", expectedLines: [] }],
        allow: [{ name: "allowed", fileName: "b.ts", source: "", expectedLines: [] }],
      },
    },
    {
      name: "an allow case names a line",
      refusal: { kind: "list-too-long", maximum: 0 },
      path: ["allow", 0, "expectedLines"],
      cases: {
        flag: [{ name: "flagged", fileName: "a.ts", source: "", expectedLines: [1] }],
        allow: [{ name: "allowed", fileName: "b.ts", source: "", expectedLines: [2] }],
      },
    },
  ])("refuses cases where $name", ({ refusal, path, cases }) => {
    const read = readClauseCases({ document: cases });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
  });
});

describe("readClauseCases layers", () => {
  it("reads the layers a case declares", () => {
    const cases = {
      flag: [{ name: "flagged", fileName: "a.ts", source: "", expectedLines: [1] }],
      allow: [
        {
          name: "allowed",
          fileName: "b.ts",
          source: "",
          expectedLines: [],
          layers: [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: [] }],
        },
      ],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({ outcome: "ok", value: cases });
  });

  it.each([
    {
      layers: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "domain", role: "domain", folders: ["src/model"] },
      ],
      fault: { kind: "layer-named-twice", layer: "domain" },
    },
    {
      layers: [
        { name: "domain", role: "domain", folders: ["src/shared"] },
        { name: "app", role: "application", folders: ["src/shared"] },
      ],
      fault: { kind: "layer-folder-listed-twice", folder: "src/shared" },
    },
    {
      layers: [
        { name: "domain", role: "domain", folders: ["src/domain"], reaches: ["app"] },
        { name: "app", role: "application", folders: ["src/app"] },
      ],
      fault: { kind: "later-layer-reached", layer: "domain", reached: "app" },
    },
    {
      layers: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "app", role: "application", folders: ["src/app"], reaches: ["domain", "domain"] },
      ],
      fault: { kind: "layer-reached-twice", layer: "app", reached: "domain" },
    },
  ])("refuses a case whose layers hold the fault $fault.kind", ({ layers, fault }) => {
    const cases = {
      flag: [{ name: "flagged", fileName: "a.ts", source: "", expectedLines: [1], layers }],
      allow: [{ name: "allowed", fileName: "b.ts", source: "", expectedLines: [] }],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "case-layers-refused", sourceCase: "flagged", fault }],
    });
  });

  it("gives a case's repeated layer beside a field another case lacks", () => {
    const layers = [
      { name: "domain", role: "domain", folders: ["src/domain"] },
      { name: "domain", role: "domain", folders: ["src/model"] },
    ];
    const cases = {
      flag: [{ name: "unlined", fileName: "a.ts", source: "", expectedLines: [] }],
      allow: [{ name: "layered", fileName: "b.ts", source: "", expectedLines: [], layers }],
    };

    const read = readClauseCases({ document: cases });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["flag", 0, "expectedLines"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
        {
          kind: "case-layers-refused",
          sourceCase: "layered",
          fault: { kind: "layer-named-twice", layer: "domain" },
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

describe("clauseSettingDeclarationsSchema", () => {
  it("reads each declared setting with its default and choices", () => {
    const declared = { severity: { default: "error", choices: ["error", "warn"] } };

    const parsed = clauseSettingDeclarationsSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: declared });
  });

  it.each(["text-list", "pattern-list", "value"])("reads a setting declared as a %s", (kind) => {
    const declared = { owners: { kind, default: [] } };

    const parsed = clauseSettingDeclarationsSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: declared });
  });

  it("refuses a setting declared as a kind Hone does not name", () => {
    const declared = { owners: { kind: "number-list", default: [] } };

    const parsed = clauseSettingDeclarationsSchema.safeParse(declared);

    assert(!parsed.success);
    expect(parsed.error.issues).toEqual([
      {
        code: "invalid_value",
        values: ["text-list", "pattern-list", "value"],
        path: ["owners", "kind"],
        message: 'Invalid option: expected one of "text-list"|"pattern-list"|"value"',
      },
    ]);
  });

  it("reads no settings as none declared", () => {
    const declared = undefined;

    const parsed = clauseSettingDeclarationsSchema.safeParse(declared);

    expect(parsed).toEqual({ success: true, data: {} });
  });
});

describe("mapSettingDeclarationsToRefusedFields", () => {
  it("refuses nothing in declarations whose defaults are among their choices", () => {
    const declarations = clauseSettingDeclarationsSchema.parse({
      severity: { default: "error", choices: ["error", "warn"] },
      owners: { kind: "text-list", default: [] },
    });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["checkSettings"],
      declarations,
    });

    expect(refused).toEqual([]);
  });

  it("refuses a setting named for the clause's editions", () => {
    const declarations = clauseSettingDeclarationsSchema.parse({ edition: { default: "1" } });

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
    const declarations = clauseSettingDeclarationsSchema.parse({
      severity: { default: "error", choices: ["error", 2, true] },
    });

    const refused = mapSettingDeclarationsToRefusedFields({
      path: ["clauses", 1, "clauseSettings"],
      declarations,
    });

    expect(refused).toEqual([
      {
        kind: "field-refused",
        path: ["clauses", 1, "clauseSettings", "severity", "choices", 1],
        refusal: { kind: "kind-unlike-default", expected: "string" },
      },
      {
        kind: "field-refused",
        path: ["clauses", 1, "clauseSettings", "severity", "choices", 2],
        refusal: { kind: "kind-unlike-default", expected: "string" },
      },
    ]);
  });

  it("refuses a default that is none of its choices", () => {
    const declarations = clauseSettingDeclarationsSchema.parse({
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
    const declarations = clauseSettingDeclarationsSchema.parse({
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
