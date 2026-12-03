import type { Result } from "../../../../../domain/result.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { NamespaceSources } from "../pieces/namespace-sources.ts";
import { createNamespacePluginText } from "./namespace-plugin-text.ts";

export type VersionOneImport = {
  readonly statement: string;
  readonly importName: string;
  readonly namespace: string;
};

type VersionOneNamespace = { readonly discipline: number; readonly namespace: string };

const VERSION_ONE_NAMESPACES: readonly VersionOneNamespace[] = [
  { discipline: 1, namespace: "hone-cd1" },
  { discipline: 2, namespace: "hone-cd2" },
  { discipline: 6, namespace: "hone-cd6" },
  { discipline: 7, namespace: "hone-cd7" },
  { discipline: 10, namespace: "hone-cd10" },
  { discipline: 14, namespace: "hone" },
  { discipline: 27, namespace: "hone-cd27" },
  { discipline: 40, namespace: "hone-cd40" },
  { discipline: 41, namespace: "hone-cd41" },
  { discipline: 42, namespace: "hone-cd42" },
  { discipline: 44, namespace: "hone-cd44" },
];

const createVersionOneSpecifier = (request: { readonly discipline: number }): string => {
  const stem = `cd${request.discipline}`;
  return `${TOOL_IDENTITY.packageName}/mechanisms/eslint/CD-${request.discipline}/${stem}/${stem}.eslint-plugin.js`;
};

export const VERSION_ONE_PLUGIN_NAMESPACES: ReadonlyMap<string, string> = new Map(
  VERSION_ONE_NAMESPACES.map((entry) => [createVersionOneSpecifier(entry), entry.namespace]),
);

const IMPORT_STATEMENT = /^import ([A-Za-z_$][\w$]*) from "([^"\\\n]*)";/gm;

export const findVersionOneImports = (request: {
  readonly text: string;
}): readonly VersionOneImport[] =>
  [...request.text.matchAll(IMPORT_STATEMENT)].flatMap(([statement, importName, specifier]) => {
    const namespace =
      specifier === undefined ? undefined : VERSION_ONE_PLUGIN_NAMESPACES.get(specifier);
    return namespace === undefined || importName === undefined
      ? []
      : [{ statement, importName, namespace }];
  });

const createVersionTwoStatements = (request: {
  readonly found: VersionOneImport;
  readonly namespaces: readonly NamespaceSources<string>[];
  readonly namespacePluginSpecifier: string;
}): Result<string, RunnerFailure> => {
  const { found } = request;
  const sources = request.namespaces.find(({ namespace }) => namespace === found.namespace);
  if (sources === undefined) {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: `the version 1 projection imports the ${found.namespace} rules, but no selected check draws on them`,
      },
    };
  }
  const text = createNamespacePluginText({
    namespace: found.namespace,
    importName: found.importName,
    namespacePluginSpecifier: request.namespacePluginSpecifier,
    specifiers: sources.sources,
    rules: sources.rules,
  });
  const binding =
    text.plugin === found.importName ? [] : [`const ${found.importName} = ${text.plugin};`];
  return { outcome: "ok", value: [...text.imports, ...binding].join("\n") };
};

export const mapVersionOneImportsToVersionTwo = (request: {
  readonly text: string;
  readonly imports: readonly VersionOneImport[];
  readonly namespaces: readonly NamespaceSources<string>[];
  readonly namespacePluginSpecifier: string;
}): Result<string, RunnerFailure> =>
  request.imports.reduce<Result<string, RunnerFailure>>(
    (mapped, found) => {
      if (mapped.outcome === "failed") {
        return mapped;
      }
      const statements = createVersionTwoStatements({
        found,
        namespaces: request.namespaces,
        namespacePluginSpecifier: request.namespacePluginSpecifier,
      });
      return statements.outcome === "failed"
        ? statements
        : {
            outcome: "ok",
            value: mapped.value.replace(found.statement, () => statements.value),
          };
    },
    { outcome: "ok", value: request.text },
  );
