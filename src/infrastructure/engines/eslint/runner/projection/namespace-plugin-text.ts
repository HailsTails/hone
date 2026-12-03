export type NamespacePluginText = {
  readonly imports: readonly string[];
  readonly plugin: string;
};

const importLine = (request: { readonly name: string; readonly specifier: string }): string =>
  `import ${request.name} from ${JSON.stringify(request.specifier)};`;

export const createNamespacePluginText = (request: {
  readonly importName: string;
  readonly specifiers: readonly string[];
}): NamespacePluginText => {
  const { importName, specifiers } = request;
  if (specifiers.length === 1) {
    return {
      imports: specifiers.map((specifier) => importLine({ name: importName, specifier })),
      plugin: importName,
    };
  }
  const named = specifiers.map((specifier, index) => ({
    specifier,
    name: `${importName}_${index}`,
  }));
  return {
    imports: named.map(importLine),
    plugin: `{ rules: { ${named.map(({ name }) => `...${name}.rules`).join(", ")} } }`,
  };
};
