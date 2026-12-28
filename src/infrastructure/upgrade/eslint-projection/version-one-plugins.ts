import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";

type VersionOnePlugin = {
  readonly discipline: `CD-${number}`;
  readonly namespace: string;
  readonly checks: readonly CheckAddressText[];
};

const VERSION_ONE_PLUGINS: readonly VersionOnePlugin[] = [
  {
    discipline: "CD-1",
    namespace: "hone-cd1",
    checks: ["untyped-value#explicit-any", "untyped-value#implicit-any-let"],
  },
  {
    discipline: "CD-2",
    namespace: "hone-cd2",
    checks: ["claimed-type#non-null-assertions"],
  },
  {
    discipline: "CD-6",
    namespace: "hone-cd6",
    checks: ["name-off-its-casing#naming-convention"],
  },
  {
    discipline: "CD-7",
    namespace: "hone-cd7",
    checks: ["name-off-its-casing#filename-case"],
  },
  {
    discipline: "CD-10",
    namespace: "hone-cd10",
    checks: ["thrown-non-error#throw-only-error"],
  },
  {
    discipline: "CD-14",
    namespace: "hone",
    checks: ["authored-class-or-this#class-keyword", "authored-class-or-this#static-members-only"],
  },
  {
    discipline: "CD-27",
    namespace: "hone-cd27",
    checks: ["test-switched-off#focused-tests", "test-switched-off#skipped-tests"],
  },
  {
    discipline: "CD-40",
    namespace: "hone-cd40",
    checks: ["positional-parameters#parameter-count"],
  },
  {
    discipline: "CD-41",
    namespace: "hone-cd41",
    checks: ["tangled-function#cognitive-complexity", "long-function#function-length"],
  },
  {
    discipline: "CD-42",
    namespace: "hone-cd42",
    checks: ["work-inside-a-condition#else-after-an-exit"],
  },
  {
    discipline: "CD-44",
    namespace: "hone-cd44",
    checks: ["rebinding#parameter-reassignment"],
  },
];

const createVersionOneSpecifier = (
  plugin: Pick<VersionOnePlugin, "discipline">,
): `${string}.js` => {
  const { discipline } = plugin;
  const stem = discipline.replace("-", "").toLowerCase();
  return `${TOOL_IDENTITY.packageName}/mechanisms/eslint/${discipline}/${stem}/${stem}.eslint-plugin.js`;
};

export const mapSpecifierToVersionOneNamespace = (request: {
  readonly specifier: string;
}): string | undefined =>
  VERSION_ONE_PLUGINS.find((plugin) => createVersionOneSpecifier(plugin) === request.specifier)
    ?.namespace;

export const mapCheckToVersionOneNamespace = (request: {
  readonly check: CheckAddressText;
}): string | undefined =>
  VERSION_ONE_PLUGINS.find(({ checks }) => checks.includes(request.check))?.namespace;

export const mapCheckRuleToVersionOneRuleId = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly check: CheckAddressText;
  readonly rule: string;
}): string | undefined => {
  const namespace =
    createRuleSetFacts({ ruleSet: request.ruleSet }).checks === "built-in"
      ? mapCheckToVersionOneNamespace(request)
      : undefined;
  return namespace === undefined ? undefined : `${namespace}/${request.rule}`;
};
