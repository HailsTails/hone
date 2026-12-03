export type NamespaceRules = Readonly<Record<string, object>>;

export type NamespacePlugin = {
  readonly meta: { readonly name: string };
  readonly rules: NamespaceRules;
};

type NamespaceComposition = { readonly namespace: string; readonly rules: NamespaceRules };

const createdPlugins: NamespacePlugin[] = [];

const isSameComposition = (request: {
  readonly plugin: NamespacePlugin;
  readonly composition: NamespaceComposition;
}): boolean => {
  const { plugin, composition } = request;
  const created = Object.entries(plugin.rules);
  return (
    plugin.meta.name === composition.namespace &&
    created.length === Object.keys(composition.rules).length &&
    created.every(([name, rule]) => composition.rules[name] === rule)
  );
};

const createNamespacePlugin = (composition: NamespaceComposition): NamespacePlugin => {
  const created = createdPlugins.find((plugin) => isSameComposition({ plugin, composition }));
  if (created !== undefined) {
    return created;
  }
  const plugin: NamespacePlugin = {
    meta: { name: composition.namespace },
    rules: { ...composition.rules },
  };
  createdPlugins.push(plugin);
  return plugin;
};

export default createNamespacePlugin;
