import type { NamespacePluginStatements } from "../../../application/ports/engine/projection-steps.ts";
import type { VersionTwoImports } from "../../../application/ports/upgrade/version-one-projection-port.ts";
import type { Result } from "../../../domain/result.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { mapSpecifierToVersionOneNamespace } from "./version-one-plugins.ts";

export type VersionOneImport = {
  readonly statement: string;
  readonly importName: string;
  readonly namespace: string;
};

const IMPORT_STATEMENT = /^import ([A-Za-z_$][\w$]*) from "([^"\\\n]*)";/gm;

export const findVersionOneImports = (request: {
  readonly text: string;
}): readonly VersionOneImport[] =>
  [...request.text.matchAll(IMPORT_STATEMENT)].flatMap(([statement, importName, specifier]) => {
    const namespace =
      specifier === undefined ? undefined : mapSpecifierToVersionOneNamespace({ specifier });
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
          detail: { kind: "version-one-plugin-missing", namespace: found.namespace },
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
