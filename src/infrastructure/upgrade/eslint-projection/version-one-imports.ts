import type { NamespacePluginStatements } from "../../../application/ports/engine/projection-steps.ts";
import type { VersionTwoImports } from "../../../application/ports/upgrade/version-one-projection-port.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";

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

const findRequestedPlugin = (request: {
  readonly found: VersionOneImport;
  readonly plugins: readonly NamespacePluginStatements[];
}): Result<NamespacePluginStatements, RunnerFailure> => {
  const { found } = request;
  const plugin = request.plugins.find(
    ({ namespace, importName }) => namespace === found.namespace && importName === found.importName,
  );
  return plugin === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: {
            kind: "unconverted",
            text: `the version 1 projection imports the ${found.namespace} rules, but the projection steps gave no plugin for them`,
          },
        },
      }
    : { outcome: "ok", value: plugin };
};

export const mapVersionOneImportsToVersionTwo = (request: {
  readonly text: string;
  readonly imports: readonly VersionOneImport[];
  readonly plugins: readonly NamespacePluginStatements[];
}): Result<VersionTwoImports, RunnerFailure> =>
  request.imports.reduce<Result<VersionTwoImports, RunnerFailure>>(
    (mapped, found) => {
      if (mapped.outcome === "failed") {
        return mapped;
      }
      const plugin = findRequestedPlugin({ found, plugins: request.plugins });
      if (plugin.outcome === "failed") {
        return plugin;
      }
      const binding =
        plugin.value.plugin === found.importName
          ? []
          : [`const ${found.importName} = ${plugin.value.plugin};`];
      const statements = [...plugin.value.imports, ...binding].join("\n");
      return {
        outcome: "ok",
        value: {
          text: mapped.value.text.replace(found.statement, () => statements),
          droppedNamespaces:
            plugin.value.rules.length === 0
              ? [...mapped.value.droppedNamespaces, found.namespace]
              : mapped.value.droppedNamespaces,
        },
      };
    },
    { outcome: "ok", value: { text: request.text, droppedNamespaces: [] } },
  );
