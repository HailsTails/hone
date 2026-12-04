import type { NamespaceRule } from "../pieces/namespace-sources.ts";

export type NamespacePluginText = {
  readonly imports: readonly string[];
  readonly plugin: string;
};

const createImportLine = (request: { readonly name: string; readonly specifier: string }): string =>
  `import ${request.name} from ${JSON.stringify(request.specifier)};`;

const createRuleEntry = (request: { readonly rule: string; readonly name: string }): string =>
  `${JSON.stringify(request.rule)}: ${request.name}.rules[${JSON.stringify(request.rule)}]`;

export const createNamespacePluginText = (request: {
  readonly namespace: string;
  readonly importName: string;
  readonly namespacePluginSpecifier: string;
  readonly specifiers: readonly string[];
  readonly rules: readonly NamespaceRule[];
}): NamespacePluginText => {
  const { importName, specifiers } = request;
  if (specifiers.length === 1) {
    return {
      imports: specifiers.map((specifier) => createImportLine({ name: importName, specifier })),
      plugin: importName,
    };
  }
  const named = specifiers.map((specifier, index) => ({
    specifier,
    name: `${importName}_${index}`,
  }));
  const entries = request.rules.flatMap(({ rule, source }) => {
    const imported = named[source];
    return imported === undefined ? [] : [createRuleEntry({ rule, name: imported.name })];
  });
  const create = `${importName}_create`;
  return {
    imports: [
      createImportLine({ name: create, specifier: request.namespacePluginSpecifier }),
      ...named.map(createImportLine),
    ],
    plugin: `${create}({ namespace: ${JSON.stringify(request.namespace)}, rules: { ${entries.join(", ")} } })`,
  };
};
