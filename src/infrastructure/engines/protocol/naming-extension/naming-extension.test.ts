import { assert, describe, expect, it, vi } from "vitest";

import {
  createExtendedNamingCreate,
  createExtendedNamingRule,
  createExtendedNamingRules,
  createNamingExtension,
  mergeNodeListeners,
} from "./naming-extension.ts";

describe("createNamingExtension", () => {
  it("reports a skipped name that misses its pattern, in typescript-eslint's own message", () => {
    const report = vi.fn<(descriptor: unknown) => void>();
    const context = {
      options: [
        { selector: "variable", format: null, custom: { regex: "^[A-Z]", match: true } },
        { selector: "parameter", format: null, custom: { regex: "^[a-z][A-Za-z]*$", match: true } },
      ],
      report,
    };
    const thrown = { type: "Identifier", name: "Thrown_Error" };

    const listeners = createNamingExtension({ context });
    const listen = listeners["CatchClause"];
    assert(listen !== undefined);
    listen({ param: thrown });

    expect(report.mock.calls).toStrictEqual([
      [
        {
          node: thrown,
          messageId: "satisfyCustom",
          data: {
            type: "Parameter",
            name: "Thrown_Error",
            regexMatch: "match",
            regex: "/^[a-z][A-Za-z]*$/u",
          },
        },
      ],
    ]);
  });

  it("leaves a skipped name that meets its pattern alone", () => {
    const report = vi.fn<(descriptor: unknown) => void>();
    const context = {
      options: [
        { selector: "parameter", format: null, custom: { regex: "^[a-z][A-Za-z]*$", match: true } },
      ],
      report,
    };

    const listeners = createNamingExtension({ context });
    const listen = listeners["CatchClause"];
    assert(listen !== undefined);
    listen({ param: { type: "Identifier", name: "thrownError" } });

    expect(report.mock.calls).toStrictEqual([]);
  });

  it("checks a kind only against the pattern of its own selector and modifiers", () => {
    const report = vi.fn<(descriptor: unknown) => void>();
    const context = {
      options: [
        {
          selector: "import",
          modifiers: ["namespace"],
          format: null,
          custom: { regex: "^[a-z]", match: true },
        },
      ],
      report,
    };

    const listeners = createNamingExtension({ context });
    const listenToCatch = listeners["CatchClause"];
    const listenToImport = listeners["ImportSpecifier"];
    assert(listenToCatch !== undefined);
    assert(listenToImport !== undefined);
    listenToCatch({ param: { type: "Identifier", name: "Thrown_Error" } });
    listenToImport({
      imported: { type: "Identifier", name: "source" },
      local: { type: "Identifier", name: "Local_Alias" },
    });

    expect(report.mock.calls).toStrictEqual([]);
  });

  it.each([
    {
      kind: "renamed-import",
      nodeType: "ImportSpecifier",
      node: {
        imported: { type: "Identifier", name: "source" },
        local: { type: "Identifier", name: "Wrong_Name" },
      },
      type: "Import",
      regex: "/^defaultImport$/u",
    },
    {
      kind: "renamed-export",
      nodeType: "ExportSpecifier",
      node: {
        local: { type: "Identifier", name: "source" },
        exported: { type: "Identifier", name: "Wrong_Name" },
      },
      type: "Export",
      regex: "/^defaultImport$/u",
    },
    {
      kind: "namespace-export",
      nodeType: "ExportAllDeclaration",
      node: { exported: { type: "Identifier", name: "Wrong_Name" } },
      type: "Export",
      regex: "/^namespaceImport$/u",
    },
    {
      kind: "namespace",
      nodeType: "TSModuleDeclaration",
      node: { kind: "namespace", id: { type: "Identifier", name: "Wrong_Name" } },
      type: "Namespace",
      regex: "/^type$/u",
    },
    {
      kind: "catch-parameter",
      nodeType: "CatchClause",
      node: { param: { type: "Identifier", name: "Wrong_Name" } },
      type: "Parameter",
      regex: "/^parameter$/u",
    },
    {
      kind: "signature-parameter",
      nodeType: "TSFunctionType",
      node: { params: [{ type: "Identifier", name: "Wrong_Name" }] },
      type: "Parameter",
      regex: "/^parameter$/u",
    },
    {
      kind: "index-key",
      nodeType: "TSIndexSignature",
      node: { parameters: [{ type: "Identifier", name: "Wrong_Name" }] },
      type: "Parameter",
      regex: "/^parameter$/u",
    },
    {
      kind: "mapped-key",
      nodeType: "TSMappedType",
      node: { key: { type: "Identifier", name: "Wrong_Name" } },
      type: "Type Parameter",
      regex: "/^type$/u",
    },
    {
      kind: "inferred-type",
      nodeType: "TSInferType",
      node: { typeParameter: { name: { type: "Identifier", name: "Wrong_Name" } } },
      type: "Type Parameter",
      regex: "/^type$/u",
    },
  ] as const)("checks a $kind against its own pattern", (row) => {
    const report = vi.fn<(descriptor: unknown) => void>();
    const context = {
      options: [
        {
          selector: "import",
          modifiers: ["default"],
          custom: { regex: "^defaultImport$", match: true },
        },
        {
          selector: "import",
          modifiers: ["namespace"],
          custom: { regex: "^namespaceImport$", match: true },
        },
        { selector: "parameter", custom: { regex: "^parameter$", match: true } },
        { selector: "typeLike", custom: { regex: "^type$", match: true } },
      ],
      report,
    };

    const listeners = createNamingExtension({ context });
    const listen = listeners[row.nodeType];
    assert(listen !== undefined);
    listen(row.node);

    expect(report.mock.calls).toStrictEqual([
      [
        {
          node: { type: "Identifier", name: "Wrong_Name" },
          messageId: "satisfyCustom",
          data: { type: row.type, name: "Wrong_Name", regexMatch: "match", regex: row.regex },
        },
      ],
    ]);
  });

  it.each([
    { nodeType: "ImportSpecifier" },
    { nodeType: "ExportSpecifier" },
    { nodeType: "ExportAllDeclaration" },
    { nodeType: "TSModuleDeclaration" },
    { nodeType: "CatchClause" },
    { nodeType: "TSFunctionType" },
    { nodeType: "TSConstructorType" },
    { nodeType: "TSMethodSignature" },
    { nodeType: "TSCallSignatureDeclaration" },
    { nodeType: "TSConstructSignatureDeclaration" },
    { nodeType: "TSIndexSignature" },
    { nodeType: "TSMappedType" },
    { nodeType: "TSInferType" },
  ] as const)("listens for $nodeType", ({ nodeType }) => {
    const context = { options: [], report: () => undefined };

    const listeners = createNamingExtension({ context });
    const listen = listeners[nodeType];

    expect(typeof listen).toBe("function");
  });

  it("adds no listener when the context is not a rule's context", () => {
    const context = { options: "parameter" };

    const listeners = createNamingExtension({ context });

    expect(listeners).toStrictEqual({});
  });
});

describe("mergeNodeListeners", () => {
  it("runs the upstream listener and then the extension's on a node both listen for", () => {
    const sharedUpstream = vi.fn<(node: unknown) => void>();
    const sharedExtension = vi.fn<(node: unknown) => void>();
    const fileStart = vi.fn<() => void>();
    const upstream = { shared: sharedUpstream, fileStart };
    const extension = { shared: sharedExtension };
    const node = { type: "CatchClause" };

    const merged = mergeNodeListeners({ upstream, extension });
    const shared = merged.shared;
    shared(node);

    expect(sharedUpstream).toHaveBeenCalledBefore(sharedExtension);
    expect({
      upstream: sharedUpstream.mock.calls,
      extension: sharedExtension.mock.calls,
      fileStart: merged.fileStart,
    }).toStrictEqual({ upstream: [[node]], extension: [[node]], fileStart });
  });

  it("adds the extension's listener for a node upstream does not listen for", () => {
    const listener = vi.fn<(node: unknown) => void>();
    const fileStart = vi.fn<() => void>();
    const upstream = { fileStart };
    const extension = { inferred: listener };

    const merged = mergeNodeListeners({ upstream, extension });

    expect(merged).toStrictEqual({ fileStart, inferred: listener });
  });
});

describe("createExtendedNamingCreate", () => {
  it("gives the upstream rule's listeners and the skipped names' listeners on one context", () => {
    const report = vi.fn<(descriptor: unknown) => void>();
    const fileStart = vi.fn<() => void>();
    const upstreamCreate = vi
      .fn<(context: unknown) => Readonly<Record<string, unknown>>>()
      .mockReturnValueOnce({ fileStart });
    const context = {
      options: [{ selector: "typeLike", format: null, custom: { regex: "^[A-Z]", match: true } }],
      report,
    };
    const inferred = { type: "Identifier", name: "item" };

    const extendedCreate = createExtendedNamingCreate({ create: upstreamCreate });
    const created = extendedCreate(context);
    const listen = created["TSInferType"];
    assert(listen !== undefined);
    listen({ typeParameter: { name: inferred } });

    expect({
      fileStart: created["fileStart"],
      asked: upstreamCreate.mock.calls,
      reported: report.mock.calls,
    }).toStrictEqual({
      fileStart,
      asked: [[context]],
      reported: [
        [
          {
            node: inferred,
            messageId: "satisfyCustom",
            data: { type: "Type Parameter", name: "item", regexMatch: "match", regex: "/^[A-Z]/u" },
          },
        ],
      ],
    });
  });
});

describe("createExtendedNamingRule", () => {
  it("keeps the rule's own fields and adds the skipped names to its listeners", () => {
    const meta = { type: "suggestion", messages: { satisfyCustom: "{{name}}" } };
    const fileStart = vi.fn<() => void>();
    const rule = { meta, create: () => ({ fileStart }) };
    const context = { options: [], report: () => undefined };

    const extended = createExtendedNamingRule({ rule });
    const created = extended.create(context);

    expect({
      extended,
      fileStart: created["fileStart"],
      catchClause: typeof created["CatchClause"],
    }).toStrictEqual({
      extended: { meta, create: extended.create },
      fileStart,
      catchClause: "function",
    });
  });
});

describe("createExtendedNamingRules", () => {
  it("keeps only the naming rule, with its meta, and adds the skipped names to its listeners", () => {
    const meta = { type: "suggestion", messages: { satisfyCustom: "{{name}}" } };
    const fileStart = vi.fn<() => void>();
    const rules = {
      "naming-convention": { meta, create: () => ({ fileStart }) },
      "no-explicit-any": { meta, create: () => ({}) },
    };
    const context = { options: [], report: () => undefined };

    const extended = createExtendedNamingRules({ rules });
    const naming = extended["naming-convention"];
    assert(naming !== undefined);
    const created = naming.create(context);

    expect({
      extended,
      fileStart: created["fileStart"],
      catchClause: typeof created["CatchClause"],
    }).toStrictEqual({
      extended: { "naming-convention": { meta, create: naming.create } },
      fileStart,
      catchClause: "function",
    });
  });

  it("gives no rule when the source has no naming rule", () => {
    const rules = { "no-explicit-any": { create: () => ({}) } };

    const extended = createExtendedNamingRules({ rules });

    expect(extended).toStrictEqual({});
  });
});
