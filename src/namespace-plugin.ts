export type NamespaceRules = Readonly<Record<string, object>>;

export type NamespacePlugin = {
  readonly meta: { readonly name: string };
  readonly rules: NamespaceRules;
};

type NamespaceComposition = { readonly namespace: string; readonly rules: NamespaceRules };

const createdPlugins: NamespacePlugin[] = [];

type CompositionMatch = "same" | "different";

const mapPluginToCompositionMatch = (request: {
  readonly plugin: NamespacePlugin;
  readonly composition: NamespaceComposition;
}): CompositionMatch => {
  const { plugin, composition } = request;
  const created = Object.entries(plugin.rules);
  if (plugin.meta.name !== composition.namespace) return "different";
  if (created.length !== Object.keys(composition.rules).length) return "different";
  return created.every(([name, rule]) => composition.rules[name] === rule) ? "same" : "different";
};

const createNamespacePlugin = (composition: NamespaceComposition): NamespacePlugin => {
  const created = createdPlugins.find(
    (plugin) => mapPluginToCompositionMatch({ plugin, composition }) === "same",
  );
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
