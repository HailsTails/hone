import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { mapTextToCheckNames } from "../../../domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { createNamedCheckExamplesRepository } from "./named-check-examples.ts";

const INSTALL_ROOT = "/install";

const EXAMPLES_PATH =
  "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/test-body.examples.json";

const SHARED_ROOT = "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body";

const OWNER_PATH =
  "/install/src/infrastructure/engines/walker/branch-in-a-test/test-body/piece.json";

const OWNER_DECLARATION =
  '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"test-body.ts"},"forms":{"a-let":{"symptom":"rebinding","check":"test-body"}}}';

describe("createNamedCheckExamplesRepository", () => {
  it("selects only the requested check's rows from its shared examples", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const piecePath = "/install/src/infrastructure/engines/walker/rebinding/test-body/piece.json";
    const sharedPiece =
      '{"version":2,"implementation":{"symptom":"branch-in-a-test","check":"test-body"},"examples":"with-implementation"}';
    const sharedExamples =
      '{"flag":[{"check":"branch-in-a-test#test-body","name":"branch","fileName":"test.test.ts","source":"if (value) f();","expectedLines":[1]},{"check":"rebinding#test-body","name":"rebind","fileName":"test.test.ts","source":"let value = 0;","expectedLines":[1]}],"allow":[{"check":"rebinding#test-body","name":"constant","fileName":"test.test.ts","source":"const value = 0;","expectedLines":[]}]}';
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: sharedPiece })
        .mockReturnValueOnce({ outcome: "ok", value: OWNER_DECLARATION })
        .mockReturnValueOnce({ outcome: "ok", value: sharedExamples }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(piecePath)
        .mockReturnValueOnce(OWNER_PATH)
        .mockReturnValueOnce(EXAMPLES_PATH)
        .mockReturnValueOnce(SHARED_ROOT),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "rebinding#test-body" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    assert(read.outcome === "ok");
    const {
      piece: { pieceRoot },
      examples: selected,
    } = read.value;
    expect(pieceRoot).toBe(SHARED_ROOT);
    expect(selected).toEqual([
      {
        name: "rebind",
        fileName: "test.test.ts",
        source: "let value = 0;",
        expectedLines: [1],
      },
      {
        name: "constant",
        fileName: "test.test.ts",
        source: "const value = 0;",
        expectedLines: [],
      },
    ]);
    expect(fileText.read).toHaveBeenNthCalledWith(3, { path: EXAMPLES_PATH });
    expect(fileText.exists).toHaveBeenNthCalledWith(1, { path: piecePath });
    expect(fileText.exists).toHaveBeenNthCalledWith(2, { path: OWNER_PATH });
  });

  it("reads a sharing check's own examples untagged, though its implementation homes a form on itself", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const piecePath =
      "/install/src/infrastructure/engines/walker/strictness-weakened/no-implicit-override/piece.json";
    const ownerPath =
      "/install/src/infrastructure/engines/walker/strictness-weakened/strict/piece.json";
    const examplesPath =
      "/install/src/infrastructure/engines/walker/strictness-weakened/no-implicit-override/no-implicit-override.examples.json";
    const pieceRoot = "/install/src/infrastructure/engines/walker/strictness-weakened/strict";
    const sharingPiece =
      '{"version":2,"implementation":{"symptom":"strictness-weakened","check":"strict"}}';
    const ownerPiece =
      '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"compiler-overrides.ts"},"forms":{"unresolved-reference":{"symptom":"strictness-weakened","check":"strict"}}}';
    const ownExamples =
      '{"flag":[{"name":"set","fileName":"tsconfig.json","source":"{ \\"compilerOptions\\": { \\"noImplicitOverride\\": false } }","expectedLines":[1]}],"allow":[{"name":"unset","fileName":"tsconfig.json","source":"{}","expectedLines":[]}]}';
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: sharingPiece })
        .mockReturnValueOnce({ outcome: "ok", value: ownerPiece })
        .mockReturnValueOnce({ outcome: "ok", value: ownExamples }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(piecePath)
        .mockReturnValueOnce(ownerPath)
        .mockReturnValueOnce(examplesPath)
        .mockReturnValueOnce(pieceRoot),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "strictness-weakened#no-implicit-override" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    assert(read.outcome === "ok");
    expect(read.value.examples).toEqual([
      {
        name: "set",
        fileName: "tsconfig.json",
        source: '{ "compilerOptions": { "noImplicitOverride": false } }',
        expectedLines: [1],
      },
      { name: "unset", fileName: "tsconfig.json", source: "{}", expectedLines: [] },
    ]);
  });

  it.each([
    {
      name: "a shared example without a tag",
      document:
        '{"flag":[{"name":"branch","fileName":"test.test.ts","source":"if (value) f();","expectedLines":[1]}],"allow":[]}',
      faults: [{ kind: "shared-example-without-check", example: "branch" }],
    },
    {
      name: "a tag naming an unknown check",
      document:
        '{"flag":[{"check":"rebinding#mistyped","name":"rebind","fileName":"test.test.ts","source":"let value = 0;","expectedLines":[1]}],"allow":[]}',
      faults: [
        { kind: "example-of-unknown-check", example: "rebind", check: "rebinding#mistyped" },
      ],
    },
    {
      name: "an example declaring layers its check does not read",
      document:
        '{"flag":[{"check":"branch-in-a-test#test-body","name":"branch","fileName":"src/test.test.ts","source":"if (value) f();","expectedLines":[1],"layers":[{"name":"domain","role":"domain","folders":["src"]}]}],"allow":[{"check":"branch-in-a-test#test-body","name":"plain","fileName":"src/test.test.ts","source":"f();","expectedLines":[]}]}',
      faults: [{ kind: "example-convention-unread", example: "branch", convention: "layers" }],
    },
    {
      name: "an example declaring its file generated when its check does not read generated",
      document:
        '{"flag":[{"check":"branch-in-a-test#test-body","name":"branch","fileName":"src/test.test.ts","source":"if (value) f();","expectedLines":[1]}],"allow":[{"check":"branch-in-a-test#test-body","name":"codegen-output","fileName":"src/test.test.ts","source":"if (value) f();","expectedLines":[],"generated":{"outsideParty":"graphql-codegen"}}]}',
      faults: [
        { kind: "example-convention-unread", example: "codegen-output", convention: "generated" },
      ],
    },
    {
      name: "an example declaring vendored folders when its check does not read vendored",
      document:
        '{"flag":[{"check":"branch-in-a-test#test-body","name":"branch","fileName":"src/test.test.ts","source":"if (value) f();","expectedLines":[1]}],"allow":[{"check":"branch-in-a-test#test-body","name":"bump","fileName":"vendor/acme/a.ts","source":"","expectedLines":[],"vendored":[{"folder":"vendor/acme","outsideParty":"acme","version":"2.0.0","versionAtBase":"1.0.0"}]}]}',
      faults: [{ kind: "example-convention-unread", example: "bump", convention: "vendored" }],
    },
    {
      name: "a tag that is not a check address, beside a flagged example that names no line",
      document:
        '{"flag":[{"check":"branch-in-a-test#test-body","name":"branch","fileName":"a.ts","source":"","expectedLines":[]}],"allow":[{"check":"rebinding","name":"plain","fileName":"a.ts","source":"","expectedLines":[]}]}',
      faults: [
        {
          kind: "field-refused",
          path: ["flag", 0, "expectedLines"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
        {
          kind: "field-refused",
          path: ["allow", 0, "check"],
          refusal: { kind: "text-misformed", form: "check-address" },
        },
      ],
    },
    {
      name: "an example whose layers name one layer twice",
      document:
        '{"flag":[{"check":"branch-in-a-test#test-body","name":"two-cores","fileName":"a.ts","source":"","expectedLines":[1],"layers":[{"name":"core","role":"domain","folders":["a"]},{"name":"core","role":"domain","folders":["b"]}]}],"allow":[]}',
      faults: [
        {
          kind: "case-layers-refused",
          sourceCase: "two-cores",
          fault: { kind: "layer-named-twice", layer: "core" },
        },
      ],
    },
    {
      name: "a check with no example of its own under either list",
      document:
        '{"flag":[{"check":"rebinding#test-body","name":"rebind","fileName":"a.ts","source":"","expectedLines":[1]}],"allow":[]}',
      faults: [
        { kind: "check-without-example", check: "branch-in-a-test#test-body", list: "flag" },
        { kind: "check-without-example", check: "branch-in-a-test#test-body", list: "allow" },
      ],
    },
    {
      name: "every example's undeclared edition and unread convention at once",
      document:
        '{"flag":[{"check":"branch-in-a-test#test-body","name":"early","fileName":"a.ts","source":"","expectedLines":[1],"edition":"7"}],"allow":[{"check":"branch-in-a-test#test-body","name":"late","fileName":"a.ts","source":"","expectedLines":[],"edition":"8","generated":{"outsideParty":"graphql-codegen"}}]}',
      faults: [
        { kind: "example-edition-undeclared", example: "early", edition: "7", declared: ["1"] },
        { kind: "example-edition-undeclared", example: "late", edition: "8", declared: ["1"] },
        { kind: "example-convention-unread", example: "late", convention: "generated" },
      ],
    },
  ] as const)("refuses $name", ({ document, faults }) => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("present")
        .mockReturnValueOnce("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: OWNER_DECLARATION })
        .mockReturnValueOnce({ outcome: "ok", value: document }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(OWNER_PATH)
        .mockReturnValueOnce(EXAMPLES_PATH)
        .mockReturnValueOnce(SHARED_ROOT),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "branch-in-a-test#test-body" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: EXAMPLES_PATH,
        detail: { kind: "check-examples", faults },
      },
    });
  });

  it("selects an example that declares its file generated for a check that reads generated", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"test-body.ts"},"conventions":[{"key":"generated","from":"1"}]}',
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"flag":[{"name":"branch","fileName":"a.ts","source":"","expectedLines":[1]}],"allow":[{"name":"codegen-output","fileName":"b.ts","source":"","expectedLines":[],"generated":{"outsideParty":"graphql-codegen"}}]}',
        }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(OWNER_PATH)
        .mockReturnValueOnce(EXAMPLES_PATH)
        .mockReturnValueOnce(SHARED_ROOT),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "branch-in-a-test#test-body" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    assert(read.outcome === "ok");
    const [, generated] = read.value.examples;
    expect(generated).toEqual({
      name: "codegen-output",
      fileName: "b.ts",
      source: "",
      expectedLines: [],
      generated: { outsideParty: "graphql-codegen" },
    });
  });

  it("refuses a check that shares another's examples when that piece has no form for it", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"version":2,"implementation":{"symptom":"branch-in-a-test","check":"test-body"},"examples":"with-implementation"}',
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"test-body.ts"}}',
        }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce("/install/rebinding/piece.json")
        .mockReturnValueOnce(OWNER_PATH)
        .mockReturnValueOnce(EXAMPLES_PATH)
        .mockReturnValueOnce(SHARED_ROOT),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "rebinding#test-body" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/rebinding/piece.json",
        detail: {
          kind: "examples-shared-without-form",
          check: "rebinding#test-body",
          owner: "branch-in-a-test#test-body",
        },
      },
    });
  });

  it("passes on the JSON parser's own words when the examples are not JSON", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: OWNER_DECLARATION })
        .mockReturnValueOnce({ outcome: "ok", value: "no json" }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(OWNER_PATH)
        .mockReturnValueOnce(EXAMPLES_PATH)
        .mockReturnValueOnce(SHARED_ROOT),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "branch-in-a-test#test-body" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: EXAMPLES_PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.stringContaining("no json") },
      },
    });
  });

  it("reads a team's check from the engines folder under its rule set root", () => {
    const roots = { installRoot: INSTALL_ROOT, acme: "/repo/acme" };
    assert(areAbsolutePaths(roots));
    const { installRoot, acme } = roots;
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"scratch-files.ts"}}',
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value:
            '{"flag":[{"name":"scratch","fileName":"src/a.scratch.ts","source":"","expectedLines":[1]}],"allow":[{"name":"kept","fileName":"src/a.ts","source":"","expectedLines":[]}]}',
        }),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce("/repo/acme/engines/walker/scratch-file/scratch-files/piece.json")
        .mockReturnValueOnce(
          "/repo/acme/engines/walker/scratch-file/scratch-files/scratch-files.examples.json",
        )
        .mockReturnValueOnce("/repo/acme/engines/walker/scratch-file/scratch-files"),
    };
    const examples = createNamedCheckExamplesRepository({ fileText, path });

    const checkNames = mapTextToCheckNames({ text: "scratch-file#scratch-files" });
    assert(checkNames !== undefined);
    examples.read({
      installRoot: installRoot,
      ruleSetRoot: acme,
      check: checkNames,
      engine: "walker",
    });

    expect(path.join).toHaveBeenNthCalledWith(1, {
      segments: ["/repo/acme", "engines", "walker", "scratch-file", "scratch-files", "piece.json"],
    });
  });

  it("gives a check's piece its need for types", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const examples = createNamedCheckExamplesRepository({
      fileText: {
        exists: () => "present",
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value:
              '{"version":2,"anchor":{"kind":"file"},"settings":{"module":"unread.ts","types":"read"}}',
          })
          .mockReturnValueOnce({
            outcome: "ok",
            value:
              '{"flag":[{"name":"unread","fileName":"src/a.ts","source":"save();","expectedLines":[1]}],"allow":[{"name":"read","fileName":"src/a.ts","source":"","expectedLines":[]}]}',
          }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/install/unread") },
    });

    const checkNames = mapTextToCheckNames({ text: "unread#outcome" });
    assert(checkNames !== undefined);
    const read = examples.read({
      installRoot: installRoot.value,
      ruleSetRoot: installRoot.value,
      check: checkNames,
      engine: "walker",
    });

    expect(read).toHaveProperty("value.piece.typeNeed", "needs-types");
  });
});
