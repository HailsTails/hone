import { createNamespaceComposition, type NamespaceRule } from "../pieces/namespace-sources.ts";

export type NamespacePluginText = {
  readonly imports: readonly string[];
  readonly plugin: string;
};

const createImportLine = (request: { readonly name: string; readonly specifier: string }): string =>
  `import ${request.name} from ${JSON.stringify(request.specifier)};`;

export const createNamespacePluginText = (request: {
  readonly namespace: string;
  readonly importName: string;
  readonly namespacePluginSpecifier: string;
  readonly specifiers: readonly string[];
  readonly rules: readonly NamespaceRule[];
}): NamespacePluginText => {
  const { importName } = request;
  const composition = createNamespaceComposition({
    sources: request.specifiers,
    rules: request.rules,
  });
  switch (composition.kind) {
    case "module":
      return {
        imports: [createImportLine({ name: importName, specifier: composition.source })],
        plugin: importName,
      };
    case "combined": {
      const named = composition.sources.map((specifier, index) => ({
        specifier,
        name: `${importName}_${index}`,
      }));
      const create = `${importName}_create`;
      const plugins = named.map(({ name }) => name).join(", ");
      return {
        imports: [
          createImportLine({ name: create, specifier: request.namespacePluginSpecifier }),
          ...named.map(createImportLine),
        ],
        plugin: `${create}({ namespace: ${JSON.stringify(request.namespace)}, plugins: [${plugins}], selected: ${JSON.stringify(composition.selected)} })`,
      };
    }
  }
};
