import { type Node, parse, type ParseError, parseTree } from "jsonc-parser";

import type { Result } from "../../domain/result.ts";

export type JsoncParsePort<Value> = {
  readonly parse: (request: {
    readonly source: string;
  }) => Result<Value, { readonly detail: string }>;
};

export type JsoncProviderCall<Value> = (request: { readonly source: string }) => {
  readonly value: Value;
  readonly errors: readonly ParseError[];
};

export const createJsoncParsePort = <Value>(options: {
  readonly parseProvider: JsoncProviderCall<Value>;
}): JsoncParsePort<Value> => ({
  parse: (request) => {
    try {
      const providerParse = options.parseProvider({ source: request.source });
      const firstDiagnostic = providerParse.errors[0];
      if (firstDiagnostic !== undefined) {
        return {
          outcome: "failed",
          error: {
            detail: `JSONC parse error ${firstDiagnostic.error} at offset ${firstDiagnostic.offset} (length ${firstDiagnostic.length})`,
          },
        };
      }
      return { outcome: "ok", value: providerParse.value };
    } catch (thrown) {
      return {
        outcome: "failed",
        error: { detail: thrown instanceof Error ? thrown.message : String(thrown) },
      };
    }
  },
});

export type TrailingCommas = "allowed" | "refused";

const defaultProviderCallOf =
  <Value>(options: {
    readonly trailingCommas: TrailingCommas;
    readonly read: (...arguments_: Parameters<typeof parseTree>) => Value;
  }): JsoncProviderCall<Value> =>
  (request) => {
    const errors: ParseError[] = [];
    const parsedValue = options.read(request.source, errors, {
      allowTrailingComma: options.trailingCommas === "allowed",
    });
    return { value: parsedValue, errors };
  };

export const createDefaultJsoncParsePort = (options: {
  readonly trailingCommas: TrailingCommas;
}): JsoncParsePort<unknown> =>
  createJsoncParsePort({
    parseProvider: defaultProviderCallOf<unknown>({ ...options, read: parse }),
  });

export type JsoncSpan = { readonly offset: number; readonly length: number };

export type JsoncProperty = {
  readonly key: string;
  readonly keySpan: JsoncSpan;
  readonly value: JsoncTree;
};

export type JsoncTree =
  | {
      readonly kind: "object";
      readonly span: JsoncSpan;
      readonly properties: readonly JsoncProperty[];
    }
  | { readonly kind: "array"; readonly span: JsoncSpan; readonly elements: readonly JsoncTree[] }
  | { readonly kind: "string"; readonly span: JsoncSpan; readonly value: string }
  | { readonly kind: "number"; readonly span: JsoncSpan; readonly value: number }
  | { readonly kind: "true"; readonly span: JsoncSpan }
  | { readonly kind: "false"; readonly span: JsoncSpan }
  | { readonly kind: "null"; readonly span: JsoncSpan };

const mapNodeToProperty = (node: Node): readonly JsoncProperty[] => {
  const [keyNode, valueNode] = node.children ?? [];
  if (keyNode === undefined || valueNode === undefined) return [];
  const tree = mapNodeToTree(valueNode);
  return typeof keyNode.value === "string" && tree !== undefined
    ? [
        {
          key: keyNode.value,
          keySpan: { offset: keyNode.offset, length: keyNode.length },
          value: tree,
        },
      ]
    : [];
};

const mapNodeToTree = (node: Node): JsoncTree | undefined => {
  const span = { offset: node.offset, length: node.length };
  const written: unknown = node.value;
  switch (node.type) {
    case "object":
      return { kind: "object", span, properties: (node.children ?? []).flatMap(mapNodeToProperty) };
    case "array":
      return {
        kind: "array",
        span,
        elements: (node.children ?? []).flatMap((element) => mapNodeToTree(element) ?? []),
      };
    case "string":
      return typeof written === "string" ? { kind: "string", span, value: written } : undefined;
    case "number":
      return typeof written === "number" ? { kind: "number", span, value: written } : undefined;
    case "boolean":
      return { kind: written === true ? "true" : "false", span };
    case "null":
      return { kind: "null", span };
    case "property":
      return undefined;
  }
};

const mapRootToTree = (root: Node | undefined): JsoncTree | undefined =>
  root === undefined ? undefined : mapNodeToTree(root);

export const createDefaultJsoncTreePort = (options: {
  readonly trailingCommas: TrailingCommas;
}): JsoncParsePort<JsoncTree | undefined> =>
  createJsoncParsePort({
    parseProvider: defaultProviderCallOf({
      ...options,
      read: (...parseTreeArguments) => mapRootToTree(parseTree(...parseTreeArguments)),
    }),
  });
