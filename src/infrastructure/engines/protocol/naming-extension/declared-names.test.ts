import { describe, expect, it } from "vitest";

import { mapNodeToDeclaredNames } from "./declared-names.ts";

describe("the names each declaring node declares beyond typescript-eslint's selectors", () => {
  it.each([
    {
      name: "a renamed import names its local binding",
      nodeType: "ImportSpecifier",
      node: {
        imported: { type: "Identifier", name: "source" },
        local: { type: "Identifier", name: "local_alias" },
      },
      declared: [
        {
          kind: "renamed-import",
          name: "local_alias",
          node: { type: "Identifier", name: "local_alias" },
        },
      ],
    },
    {
      name: "an import renamed from a quoted name declares nothing, as typescript-eslint checks it",
      nodeType: "ImportSpecifier",
      node: {
        imported: { type: "Literal", value: "source-name" },
        local: { type: "Identifier", name: "local_alias" },
      },
      declared: [],
    },
    {
      name: "an import kept under its own name declares nothing",
      nodeType: "ImportSpecifier",
      node: {
        imported: { type: "Identifier", name: "named_import" },
        local: { type: "Identifier", name: "named_import" },
      },
      declared: [],
    },
    {
      name: "a default import renamed by name is left to typescript-eslint",
      nodeType: "ImportSpecifier",
      node: {
        imported: { type: "Identifier", name: "default" },
        local: { type: "Identifier", name: "local_widget" },
      },
      declared: [],
    },
    {
      name: "a renamed export names its outward name",
      nodeType: "ExportSpecifier",
      node: {
        local: { type: "Identifier", name: "local_alias" },
        exported: { type: "Identifier", name: "exported_alias" },
      },
      declared: [
        {
          kind: "renamed-export",
          name: "exported_alias",
          node: { type: "Identifier", name: "exported_alias" },
        },
      ],
    },
    {
      name: "an export kept under its own name declares nothing",
      nodeType: "ExportSpecifier",
      node: {
        local: { type: "Identifier", name: "named_import" },
        exported: { type: "Identifier", name: "named_import" },
      },
      declared: [],
    },
    {
      name: "an export renamed to default declares nothing",
      nodeType: "ExportSpecifier",
      node: {
        local: { type: "Identifier", name: "widget" },
        exported: { type: "Identifier", name: "default" },
      },
      declared: [],
    },
    {
      name: "an export renamed to a quoted name declares nothing",
      nodeType: "ExportSpecifier",
      node: {
        local: { type: "Identifier", name: "widget" },
        exported: { type: "Literal", value: "widget-name" },
      },
      declared: [],
    },
    {
      name: "a star export names its namespace",
      nodeType: "ExportAllDeclaration",
      node: { exported: { type: "Identifier", name: "namespace_alias" } },
      declared: [
        {
          kind: "namespace-export",
          name: "namespace_alias",
          node: { type: "Identifier", name: "namespace_alias" },
        },
      ],
    },
    {
      name: "an unnamed star export declares nothing",
      nodeType: "ExportAllDeclaration",
      node: { exported: null },
      declared: [],
    },
    {
      name: "a namespace names itself",
      nodeType: "TSModuleDeclaration",
      node: { kind: "namespace", id: { type: "Identifier", name: "local_namespace" } },
      declared: [
        {
          kind: "namespace",
          name: "local_namespace",
          node: { type: "Identifier", name: "local_namespace" },
        },
      ],
    },
    {
      name: "a dotted namespace names each of its parts",
      nodeType: "TSModuleDeclaration",
      node: {
        kind: "namespace",
        id: {
          type: "TSQualifiedName",
          left: { type: "Identifier", name: "Outer" },
          right: { type: "Identifier", name: "inner_part" },
        },
      },
      declared: [
        { kind: "namespace", name: "Outer", node: { type: "Identifier", name: "Outer" } },
        {
          kind: "namespace",
          name: "inner_part",
          node: { type: "Identifier", name: "inner_part" },
        },
      ],
    },
    {
      name: "a module declared by its quoted path declares nothing",
      nodeType: "TSModuleDeclaration",
      node: { kind: "module", id: { type: "Literal", value: "some-module" } },
      declared: [],
    },
    {
      name: "the global augmentation declares nothing",
      nodeType: "TSModuleDeclaration",
      node: { kind: "global", id: { type: "Identifier", name: "global" } },
      declared: [],
    },
    {
      name: "a catch clause names its binding",
      nodeType: "CatchClause",
      node: { param: { type: "Identifier", name: "caught_error" } },
      declared: [
        {
          kind: "catch-parameter",
          name: "caught_error",
          node: { type: "Identifier", name: "caught_error" },
        },
      ],
    },
    {
      name: "a destructured catch binding is left to the destructuring exception",
      nodeType: "CatchClause",
      node: { param: { type: "ObjectPattern", properties: [] } },
      declared: [],
    },
    {
      name: "a catch clause without a binding declares nothing",
      nodeType: "CatchClause",
      node: { param: null },
      declared: [],
    },
    {
      name: "a function type names its parameters, rest included, and not this",
      nodeType: "TSFunctionType",
      node: {
        params: [
          { type: "Identifier", name: "this" },
          { type: "Identifier", name: "function_input" },
          { type: "RestElement", argument: { type: "Identifier", name: "rest_inputs" } },
          { type: "ObjectPattern", properties: [] },
        ],
      },
      declared: [
        {
          kind: "signature-parameter",
          name: "function_input",
          node: { type: "Identifier", name: "function_input" },
        },
        {
          kind: "signature-parameter",
          name: "rest_inputs",
          node: { type: "Identifier", name: "rest_inputs" },
        },
      ],
    },
    {
      name: "a method signature names its parameters",
      nodeType: "TSMethodSignature",
      node: { params: [{ type: "Identifier", name: "method_input" }] },
      declared: [
        {
          kind: "signature-parameter",
          name: "method_input",
          node: { type: "Identifier", name: "method_input" },
        },
      ],
    },
    {
      name: "a construct signature names its parameters",
      nodeType: "TSConstructSignatureDeclaration",
      node: { params: [{ type: "Identifier", name: "built_from" }] },
      declared: [
        {
          kind: "signature-parameter",
          name: "built_from",
          node: { type: "Identifier", name: "built_from" },
        },
      ],
    },
    {
      name: "an index signature names its key",
      nodeType: "TSIndexSignature",
      node: { parameters: [{ type: "Identifier", name: "index_key" }] },
      declared: [
        {
          kind: "index-key",
          name: "index_key",
          node: { type: "Identifier", name: "index_key" },
        },
      ],
    },
    {
      name: "a mapped type names its key",
      nodeType: "TSMappedType",
      node: { key: { type: "Identifier", name: "mapped_key" } },
      declared: [
        {
          kind: "mapped-key",
          name: "mapped_key",
          node: { type: "Identifier", name: "mapped_key" },
        },
      ],
    },
    {
      name: "an infer type names its type parameter",
      nodeType: "TSInferType",
      node: { typeParameter: { name: { type: "Identifier", name: "item_type" } } },
      declared: [
        {
          kind: "inferred-type",
          name: "item_type",
          node: { type: "Identifier", name: "item_type" },
        },
      ],
    },
    {
      name: "a constructor type names its parameters",
      nodeType: "TSConstructorType",
      node: { params: [{ type: "Identifier", name: "built_input" }] },
      declared: [
        {
          kind: "signature-parameter",
          name: "built_input",
          node: { type: "Identifier", name: "built_input" },
        },
      ],
    },
    {
      name: "a call signature names its parameters",
      nodeType: "TSCallSignatureDeclaration",
      node: { params: [{ type: "Identifier", name: "called_input" }] },
      declared: [
        {
          kind: "signature-parameter",
          name: "called_input",
          node: { type: "Identifier", name: "called_input" },
        },
      ],
    },
    {
      name: "a node of another shape declares nothing",
      nodeType: "TSInferType",
      node: { typeAnnotation: null },
      declared: [],
    },
  ] as const)("$name", ({ nodeType, node, declared }) => {
    const names = mapNodeToDeclaredNames({ nodeType, node });

    expect(names).toEqual(declared);
  });
});
