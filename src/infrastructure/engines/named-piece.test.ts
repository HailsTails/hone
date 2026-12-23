import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import { createCatalogueName } from "../../domain/language-layer/catalogue-name.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { mapNamedPieceToCheckPiece, readNamedPiece, type NamedPiece } from "./named-piece.ts";

const PIECE_ROOT = "/install/src/infrastructure/engines/walker/ambient-randomness/direct-call";
const EXAMPLES_PATH =
  "/install/src/infrastructure/engines/walker/ambient-randomness/direct-call/direct-call.examples.json";
const PIECE_PATH =
  "/install/src/infrastructure/engines/walker/ambient-randomness/direct-call/piece.json";
const SUBJECT = {
  installRoot: "/install",
  ruleSetRoot: "/install",
  mechanism: "walker" as const,
};

describe("readNamedPiece", () => {
  it("binds an audit check directly from its named declaration, with the conventions it reads", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce(PIECE_PATH)
      .mockReturnValueOnce(EXAMPLES_PATH)
      .mockReturnValueOnce(PIECE_ROOT);
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value:
        '{"version":2,"anchor":{"kind":"file"},"conventions":["layers"],"settings":{"module":"ambient-randomness.ts"},"checkSettings":{"limit":{"default":3}},"editions":["1","2"]}',
    });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        anchor: { kind: "file" },
        exceptions: "allowed",
        settings: { module: "ambient-randomness.ts" },
        declarations: {
          limit: { declared: { default: 3 }, default: { kind: "value", value: 3 } },
        },
        editions: {
          declared: [firstEdition.value, secondEdition.value],
          default: firstEdition.value,
          latest: secondEdition.value,
        },
        pieceRoot: PIECE_ROOT,
        declarationPath: PIECE_PATH,
        examplesPath: EXAMPLES_PATH,
        implementation: { symptom: "ambient-randomness", check: "direct-call" },
        exampleOwner: { symptom: "ambient-randomness", check: "direct-call" },
        forms: {},
        conventions: ["layers"],
      },
    });
    expect(read).toHaveBeenCalledExactlyOnceWith({ path: PIECE_PATH });
  });

  it("binds the installed rule set's examples to the engine's declaration", () => {
    const positionalParameters = createCatalogueName("positional-parameters");
    assert(positionalParameters.outcome === "ok");
    const parameterCount = createCatalogueName("parameter-count");
    assert(parameterCount.outcome === "ok");
    const piecePath = "/install/oxlint/piece.json";
    const sharedPath = "/install/content-files/parameter-count.examples.json";
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce(piecePath)
      .mockReturnValueOnce("/install/oxlint/parameter-count.examples.json")
      .mockReturnValueOnce(sharedPath)
      .mockReturnValueOnce("/install/oxlint");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: '{"version":2,"anchor":{"kind":"file"},"settings":{"rule":"eslint/max-params"}}',
    });
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: positionalParameters.value,
      check: parameterCount.value,
      mechanism: "oxlint",
      path: { join },
      fileText: { exists, read },
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        anchor: { kind: "file" },
        exceptions: "allowed",
        settings: { rule: "eslint/max-params" },
        declarations: {},
        editions: { declared: ["1"], default: "1", latest: "1" },
        pieceRoot: "/install/oxlint",
        declarationPath: piecePath,
        examplesPath: sharedPath,
        implementation: { symptom: "positional-parameters", check: "parameter-count" },
        exampleOwner: { symptom: "positional-parameters", check: "parameter-count" },
        forms: {},
        conventions: [],
      },
    });
  });

  it("looks for a check's shared examples among the installed rule set's", () => {
    const positionalParameters = createCatalogueName("positional-parameters");
    assert(positionalParameters.outcome === "ok");
    const parameterCount = createCatalogueName("parameter-count");
    assert(parameterCount.outcome === "ok");
    const piecePath = "/install/oxlint/piece.json";
    const sharedPath = "/install/content-files/parameter-count.examples.json";
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce(piecePath)
      .mockReturnValueOnce("/install/oxlint/parameter-count.examples.json")
      .mockReturnValueOnce(sharedPath)
      .mockReturnValueOnce("/install/oxlint");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: '{"version":2,"anchor":{"kind":"file"},"settings":{"rule":"eslint/max-params"}}',
    });
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");

    readNamedPiece({
      ...SUBJECT,
      symptom: positionalParameters.value,
      check: parameterCount.value,
      mechanism: "oxlint",
      path: { join },
      fileText: { exists, read },
    });

    expect(join).toHaveBeenNthCalledWith(3, {
      segments: [
        "/install",
        "src",
        "infrastructure",
        "content-files",
        "rule-sets",
        "check-examples",
        "positional-parameters",
        "parameter-count.examples.json",
      ],
    });
  });

  it("keeps the check's declaration local while loading a shared plugin", () => {
    const nameOffItsCasing = createCatalogueName("name-off-its-casing");
    assert(nameOffItsCasing.outcome === "ok");
    const filenameCase = createCatalogueName("filename-case");
    assert(filenameCase.outcome === "ok");
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/install/eslint/filename-case/piece.json")
      .mockReturnValueOnce("/install/eslint/filename-case/filename-case.examples.json")
      .mockReturnValueOnce("/install/src/infrastructure/engines/protocol/plugin-rules");
    const fileText = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"moduleScope":"shared","settings":{"pluginModule":"filename-case.ts"}}',
      }),
    };

    const piece = readNamedPiece({
      ...SUBJECT,
      mechanism: "eslint",
      symptom: nameOffItsCasing.value,
      check: filenameCase.value,
      path: { join },
      fileText,
    });

    expect(piece).toEqual({
      outcome: "ok",
      value: {
        anchor: { kind: "file" },
        exceptions: "allowed",
        settings: { pluginModule: "filename-case.ts" },
        declarations: {},
        editions: { declared: ["1"], default: "1", latest: "1" },
        pieceRoot: "/install/src/infrastructure/engines/protocol/plugin-rules",
        declarationPath: "/install/eslint/filename-case/piece.json",
        examplesPath: "/install/eslint/filename-case/filename-case.examples.json",
        implementation: { symptom: "name-off-its-casing", check: "filename-case" },
        exampleOwner: { symptom: "name-off-its-casing", check: "filename-case" },
        forms: {},
        conventions: [],
      },
    });
  });

  it.each([
    {
      moduleScope: "piece" as const,
      segments: [
        "/install",
        "src",
        "infrastructure",
        "engines",
        "oxlint",
        "claimed-type",
        "non-null-assertions",
      ],
    },
    {
      moduleScope: "runner" as const,
      segments: ["/install", "src", "infrastructure", "engines", "oxlint", "runner"],
    },
    {
      moduleScope: "shared" as const,
      segments: ["/install", "src", "infrastructure", "engines", "protocol", "plugin-rules"],
    },
  ])(
    "finds the modules of an implementation another check points at, in $moduleScope scope",
    ({ moduleScope, segments }) => {
      const claimedType = createCatalogueName("claimed-type");
      assert(claimedType.outcome === "ok");
      const castExpressions = createCatalogueName("cast-expressions");
      assert(castExpressions.outcome === "ok");
      const join = vi.fn<PathPort["join"]>().mockReturnValue("/install/joined");
      const read = vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"version":2,"implementation":{"symptom":"claimed-type","check":"non-null-assertions"}}',
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: `{"version":2,"anchor":{"kind":"file"},"moduleScope":"${moduleScope}","settings":{"module":"assertions.ts"}}`,
        });

      const piece = readNamedPiece({
        ...SUBJECT,
        mechanism: "oxlint",
        symptom: claimedType.value,
        check: castExpressions.value,
        path: { join },
        fileText: { exists: () => "present", read },
      });

      expect(piece.outcome).toBe("ok");
      expect(join).toHaveBeenLastCalledWith({ segments });
    },
  );

  it("reads the team's own settings for a check with a built-in name", () => {
    const positionalParameters = createCatalogueName("positional-parameters");
    assert(positionalParameters.outcome === "ok");
    const parameterCount = createCatalogueName("parameter-count");
    assert(parameterCount.outcome === "ok");
    const pieceRoot = "/team/engines/eslint/positional-parameters/parameter-count";
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/team/engines/eslint/positional-parameters/parameter-count/piece.json")
      .mockReturnValueOnce(
        "/team/engines/eslint/positional-parameters/parameter-count/parameter-count.examples.json",
      )
      .mockReturnValueOnce(pieceRoot);
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
      outcome: "ok",
      value: '{"version":2,"anchor":{"kind":"file"},"settings":{"rule":"team-parameter-count"}}',
    });

    const piece = readNamedPiece({
      installRoot: "/install",
      ruleSetRoot: "/team",
      mechanism: "eslint",
      symptom: positionalParameters.value,
      check: parameterCount.value,
      path: { join },
      fileText: { exists, read },
    });

    assert(piece.outcome === "ok");
    expect(piece.value.pieceRoot).toBe(pieceRoot);
    expect(piece.value.settings).toEqual({ rule: "team-parameter-count" });
  });

  it.each([
    {
      declaration:
        '{"version":2,"implementation":{"symptom":"ambient-randomness","check":"random-call"},"settings":{"operation":"ambient"},"checkSettings":{"limit":{"default":3}}}',
      declared: ["1", "2"],
      latest: "2",
    },
    {
      declaration:
        '{"version":2,"implementation":{"symptom":"ambient-randomness","check":"random-call"},"settings":{"operation":"ambient"},"checkSettings":{"limit":{"default":3}},"editions":["1","3"]}',
      declared: ["1", "3"],
      latest: "3",
    },
  ])(
    "takes shared fields, scope and specific editions from the implementation and keeps the check's own settings and editions $latest",
    ({ declaration, declared, latest }) => {
      const ambientRandomness = createCatalogueName("ambient-randomness");
      assert(ambientRandomness.outcome === "ok");
      const directCall = createCatalogueName("direct-call");
      assert(directCall.outcome === "ok");
      const implementationPath =
        "/install/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json";
      const implementationRoot =
        "/install/src/infrastructure/engines/walker/ambient-randomness/random-call";
      const join = vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(PIECE_PATH)
        .mockReturnValueOnce(implementationPath)
        .mockReturnValueOnce(EXAMPLES_PATH)
        .mockReturnValueOnce(implementationRoot);
      const read = vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: declaration,
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"version":2,"anchor":{"kind":"keyword","keyword":"new"},"scope":"tests","settings":{"module":"random-call.ts"},"editions":["1","2"],"findingSpecificsFrom":{"target-type":"2"}}',
        });

      const piece = readNamedPiece({
        ...SUBJECT,
        symptom: ambientRandomness.value,
        check: directCall.value,
        path: { join },
        fileText: { exists: () => "present", read },
      });

      expect(piece).toEqual({
        outcome: "ok",
        value: {
          pieceRoot: implementationRoot,
          anchor: { kind: "keyword", keyword: "new" },
          exceptions: "allowed",
          scope: "tests",
          findingSpecificsFrom: { "target-type": "2" },
          settings: { module: "random-call.ts", operation: "ambient" },
          editions: { declared, default: "1", latest },
          declarations: {
            limit: { declared: { default: 3 }, default: { kind: "value", value: 3 } },
          },
          declarationPath: PIECE_PATH,
          examplesPath: EXAMPLES_PATH,
          implementation: { symptom: "ambient-randomness", check: "random-call" },
          exampleOwner: { symptom: "ambient-randomness", check: "direct-call" },
          forms: {},
          conventions: [],
        },
      });
      expect(read).toHaveBeenNthCalledWith(2, { path: implementationPath });
    },
  );

  it("takes the kind of a setting its implementation declares", () => {
    const untrackedEscape = createCatalogueName("untracked-escape");
    assert(untrackedEscape.outcome === "ok");
    const teamPointers = createCatalogueName("team-pointers");
    assert(teamPointers.outcome === "ok");
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce(PIECE_PATH)
      .mockReturnValueOnce("/install/walker/untracked-escape/directive-pointers/piece.json")
      .mockReturnValueOnce(EXAMPLES_PATH)
      .mockReturnValueOnce("/install/walker/untracked-escape/directive-pointers");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"implementation":{"symptom":"untracked-escape","check":"directive-pointers"},"checkSettings":{"trackerPatterns":{"default":["^\\\\(TEAM-\\\\d+\\\\)$"]}}}',
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"comments-directives.ts"},"checkSettings":{"trackerPatterns":{"kind":"pattern-list","default":[]}}}',
      });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: untrackedEscape.value,
      check: teamPointers.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });
    assert(piece.outcome === "ok");

    expect(piece.value.declarations).toEqual({
      trackerPatterns: {
        declared: { default: ["^\\(TEAM-\\d+\\)$"] },
        default: { kind: "pattern-list", value: [/^\(TEAM-\d+\)$/] },
      },
    });
  });

  it("refuses a setting declared as another kind than its implementation declares", () => {
    const untrackedEscape = createCatalogueName("untracked-escape");
    assert(untrackedEscape.outcome === "ok");
    const teamPointers = createCatalogueName("team-pointers");
    assert(teamPointers.outcome === "ok");
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce(PIECE_PATH)
      .mockReturnValueOnce("/install/walker/untracked-escape/directive-pointers/piece.json")
      .mockReturnValueOnce(EXAMPLES_PATH)
      .mockReturnValueOnce("/install/walker/untracked-escape/directive-pointers");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"implementation":{"symptom":"untracked-escape","check":"directive-pointers"},"checkSettings":{"trackerPatterns":{"kind":"text-list","default":[]}}}',
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"comments-directives.ts"},"checkSettings":{"trackerPatterns":{"kind":"pattern-list","default":[]}}}',
      });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: untrackedEscape.value,
      check: teamPointers.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PIECE_PATH,
        detail: {
          kind: "setting-declaration-refused",
          check: "untracked-escape#team-pointers",
          refusal: {
            kind: "kind-disagrees",
            setting: "trackerPatterns",
            declared: "text-list",
            implementation: "pattern-list",
          },
        },
      },
    });
  });

  it("reports a missing implementation at the target declaration path", () => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const implementationPath =
      "/install/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json";
    const join = vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce(PIECE_PATH)
      .mockReturnValueOnce(implementationPath);
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
      outcome: "ok",
      value:
        '{"version":2,"implementation":{"symptom":"ambient-randomness","check":"random-call"}}',
    });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists, read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: implementationPath,
        detail: { kind: "unconverted", text: "referenced implementation is missing" },
      },
    });
    expect(read).toHaveBeenCalledExactlyOnceWith({ path: PIECE_PATH });
  });

  it("names the requested check when its declaration is absent", () => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const join = vi.fn<PathPort["join"]>().mockReturnValue(PIECE_PATH);
    const read = vi.fn<FileTextPort["read"]>();

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists: () => "absent", read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-missing",
        address: "ambient-randomness#direct-call",
        mechanism: "walker",
      },
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses a pointing declaration that names the package its implementation reuses", () => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const join = vi.fn<PathPort["join"]>().mockReturnValue(PIECE_PATH);
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value:
        '{"version":2,"implementation":{"symptom":"ambient-randomness","check":"random-call"},"settings":{"reuses":"eslint"}}',
    });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PIECE_PATH,
        detail: {
          kind: "unconverted",
          text: expect.stringContaining(
            "implementation settings belong to the referenced declaration",
          ),
        },
      },
    });
  });

  it.each([
    {
      name: "a scope Hone does not declare",
      declaration: '{"version":2,"anchor":{"kind":"file"},"scope":"fixtures","settings":{}}',
    },
    {
      name: "a pointing declaration's own scope",
      declaration:
        '{"version":2,"implementation":{"symptom":"ambient-randomness","check":"random-call"},"scope":"tests"}',
    },
    {
      name: "an edition for a specific Hone does not declare",
      declaration:
        '{"version":2,"anchor":{"kind":"file"},"settings":{},"findingSpecificsFrom":{"return-type":"2"}}',
    },
    {
      name: "a specific's edition that is not a number",
      declaration:
        '{"version":2,"anchor":{"kind":"file"},"settings":{},"findingSpecificsFrom":{"target-type":"two"}}',
    },
  ])("refuses $name", ({ declaration }) => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const join = vi.fn<PathPort["join"]>().mockReturnValue(PIECE_PATH);
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: declaration });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PIECE_PATH,
        detail: { kind: "unconverted", text: expect.any(String) },
      },
    });
  });

  it("names the check and path when the declaration is malformed", () => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const join = vi.fn<PathPort["join"]>().mockReturnValue(PIECE_PATH);
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"version":1}' });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PIECE_PATH,
        detail: {
          kind: "unconverted",
          text: expect.stringContaining("ambient-randomness#direct-call"),
        },
      },
    });
  });

  it("passes on the JSON parser's own words when the declaration is not JSON", () => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const join = vi.fn<PathPort["join"]>().mockReturnValue(PIECE_PATH);
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "no json" });

    const piece = readNamedPiece({
      ...SUBJECT,
      symptom: ambientRandomness.value,
      check: directCall.value,
      path: { join },
      fileText: { exists: () => "present", read },
    });

    expect(piece).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PIECE_PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.stringContaining("no json") },
      },
    });
  });
});

describe("mapNamedPieceToCheckPiece", () => {
  it("hands settings load the conventions the check reads, its scope and its specific editions", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const names = { symptom: ambientRandomness.value, check: directCall.value };
    const editions = {
      declared: [firstEdition.value],
      default: firstEdition.value,
      latest: firstEdition.value,
    };
    const namedPiece: NamedPiece = {
      anchor: { kind: "file" },
      exceptions: "allowed",
      pieceRoot: PIECE_ROOT,
      settings: { module: "ambient-randomness.ts" },
      declarations: {},
      editions,
      forms: {},
      conventions: ["layers"],
      scope: "production",
      findingSpecificsFrom: { "target-type": secondEdition.value },
      declarationPath: PIECE_PATH,
      implementation: names,
      exampleOwner: names,
      examplesPath: EXAMPLES_PATH,
    };

    const piece = mapNamedPieceToCheckPiece(namedPiece);

    expect(piece).toEqual({
      anchor: { kind: "file" },
      exceptions: "allowed",
      pieceRoot: PIECE_ROOT,
      settings: { module: "ambient-randomness.ts" },
      declarations: {},
      editions,
      forms: {},
      conventions: ["layers"],
      scope: "production",
      findingSpecificsFrom: { "target-type": "2" },
    });
  });
});
