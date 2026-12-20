import { createHeldRules } from "./infrastructure/engines/protocol/namespace-plugin/namespace-rules.ts";

export type NamespaceRules = Readonly<Record<string, object>>;

export type NamespacePlugin = {
  readonly meta: { readonly name: string };
  readonly rules: NamespaceRules;
};

type NamespaceComposition = {
  readonly namespace: string;
  readonly rules: Readonly<Record<string, object | undefined>>;
};

const createdPlugins: NamespacePlugin[] = [];

type CompositionMatch = "same" | "different";

const mapPluginToCompositionMatch = (request: {
  readonly plugin: NamespacePlugin;
  readonly namespace: string;
  readonly rules: NamespaceRules;
}): CompositionMatch => {
  const { plugin, namespace, rules } = request;
  const created = Object.entries(plugin.rules);
  if (plugin.meta.name !== namespace) return "different";
  if (created.length !== Object.keys(rules).length) return "different";
  return created.every(([name, rule]) => rules[name] === rule) ? "same" : "different";
};

const createNamespacePlugin = (composition: NamespaceComposition): NamespacePlugin => {
  const { namespace } = composition;
  const rules = createHeldRules({ selected: composition.rules });
  const created = createdPlugins.find(
    (plugin) => mapPluginToCompositionMatch({ plugin, namespace, rules }) === "same",
  );
  if (created !== undefined) {
    return created;
  }
  const plugin: NamespacePlugin = { meta: { name: namespace }, rules };
  createdPlugins.push(plugin);
  return plugin;
};

export default createNamespacePlugin;
