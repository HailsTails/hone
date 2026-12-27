import {
  createChosenRules,
  createCombinedRules,
  createHeldRules,
  type RuleHolder,
} from "./infrastructure/engines/protocol/namespace-plugin/namespace-rules.ts";

export type NamespaceRules = Readonly<Record<string, object>>;

export type NamespacePlugin = {
  readonly meta: { readonly name: string };
  readonly rules: NamespaceRules;
};

type SelectedComposition = {
  readonly namespace: string;
  readonly rules: Readonly<Record<string, object | undefined>>;
};

type CombinedComposition = {
  readonly namespace: string;
  readonly plugins: readonly RuleHolder<object>[];
  readonly selected: Readonly<Record<string, number>>;
};

type CombinedPlugin = {
  readonly plugin: NamespacePlugin;
  readonly plugins: readonly RuleHolder<object>[];
  readonly rules: Record<string, object>;
};

const selectedPlugins: NamespacePlugin[] = [];

const combinedPlugins: CombinedPlugin[] = [];

type CompositionMatch = "same" | "different";

const mapSelectedToCompositionMatch = (request: {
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

const createSelectedPlugin = (composition: SelectedComposition): NamespacePlugin => {
  const { namespace } = composition;
  const rules = createHeldRules({ selected: composition.rules });
  const created = selectedPlugins.find(
    (plugin) => mapSelectedToCompositionMatch({ plugin, namespace, rules }) === "same",
  );
  if (created !== undefined) {
    return created;
  }
  const plugin: NamespacePlugin = { meta: { name: namespace }, rules };
  selectedPlugins.push(plugin);
  return plugin;
};

const mapCombinedToCompositionMatch = (request: {
  readonly combined: CombinedPlugin;
  readonly composition: CombinedComposition;
  readonly chosen: NamespaceRules;
}): CompositionMatch => {
  const { combined, composition, chosen } = request;
  if (combined.plugin.meta.name !== composition.namespace) return "different";
  if (combined.plugins.length !== composition.plugins.length) return "different";
  if (!combined.plugins.every((plugin, index) => plugin === composition.plugins[index])) {
    return "different";
  }
  return Object.entries(chosen).every(
    ([name, rule]) => !Object.hasOwn(combined.rules, name) || combined.rules[name] === rule,
  )
    ? "same"
    : "different";
};

const createCombinedPlugin = (composition: CombinedComposition): NamespacePlugin => {
  const chosen = createChosenRules(composition);
  const created = combinedPlugins.find(
    (combined) => mapCombinedToCompositionMatch({ combined, composition, chosen }) === "same",
  );
  if (created !== undefined) {
    const added = Object.entries(chosen).filter(([name]) => !Object.hasOwn(created.rules, name));
    Object.assign(created.rules, Object.fromEntries(added));
    return created.plugin;
  }
  const rules = createCombinedRules(composition);
  const plugin: NamespacePlugin = { meta: { name: composition.namespace }, rules };
  combinedPlugins.push({ plugin, plugins: composition.plugins, rules });
  return plugin;
};

const createNamespacePlugin = (
  composition: SelectedComposition | CombinedComposition,
): NamespacePlugin =>
  "plugins" in composition ? createCombinedPlugin(composition) : createSelectedPlugin(composition);

export default createNamespacePlugin;
