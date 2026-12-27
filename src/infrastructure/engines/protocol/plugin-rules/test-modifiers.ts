import {
  type RuleContext,
  siteRule,
  type SiteObservers,
  type SourceLocation,
} from "./rule-sites.ts";
import {
  CONDITIONAL_AND_TODO_MEMBERS,
  FOCUSED_BARE_NAMES,
  FOCUSED_MEMBERS,
  SKIPPED_BARE_NAMES,
  SKIPPED_MEMBERS,
  TEST_FUNCTION_NAMES,
} from "./test-names.ts";

type CalleeNode = {
  readonly type: string;
  readonly name?: string;
  readonly value?: unknown;
  readonly object?: CalleeNode;
  readonly property?: CalleeNode;
  readonly loc?: SourceLocation | null;
};

type CalleeLink = { readonly name: string; readonly node: CalleeNode };

type CalleeChain = { readonly root: CalleeLink; readonly members: readonly CalleeLink[] };

type TestModifier = {
  readonly bareNames: ReadonlySet<string>;
  readonly roots: ReadonlySet<string>;
  readonly members: ReadonlySet<string>;
};

const FOCUSED: TestModifier = {
  bareNames: FOCUSED_BARE_NAMES,
  roots: TEST_FUNCTION_NAMES,
  members: FOCUSED_MEMBERS,
};

const SKIPPED: TestModifier = {
  bareNames: SKIPPED_BARE_NAMES,
  roots: TEST_FUNCTION_NAMES,
  members: SKIPPED_MEMBERS,
};

const CONDITIONAL_AND_TODO = "conditional-and-todo";

const EXTENDED_SKIPS: TestModifier = {
  ...SKIPPED,
  members: new Set([...SKIPPED_MEMBERS, ...CONDITIONAL_AND_TODO_MEMBERS]),
};

const memberName = (request: { readonly property: CalleeNode | undefined }): string | undefined => {
  if (request.property?.type === "Identifier") {
    return request.property.name;
  }
  return typeof request.property?.value === "string" ? request.property.value : undefined;
};

const calleeChainOf = (request: {
  readonly callee: CalleeNode;
  readonly members: readonly CalleeLink[];
}): CalleeChain | undefined => {
  if (request.callee.type === "Identifier" && request.callee.name !== undefined) {
    return { root: { name: request.callee.name, node: request.callee }, members: request.members };
  }
  if (request.callee.type !== "MemberExpression" || request.callee.object === undefined) {
    return undefined;
  }
  const name = memberName({ property: request.callee.property });
  if (name === undefined || request.callee.property === undefined) {
    return undefined;
  }
  return calleeChainOf({
    callee: request.callee.object,
    members: [{ name, node: request.callee.property }, ...request.members],
  });
};

const modifiedLink = (request: {
  readonly callee: CalleeNode;
  readonly modifier: TestModifier;
}): CalleeLink | undefined => {
  const chain = calleeChainOf({ callee: request.callee, members: [] });
  if (chain === undefined) {
    return undefined;
  }
  if (chain.members.length === 0) {
    return request.modifier.bareNames.has(chain.root.name) ? chain.root : undefined;
  }
  const links = [chain.root, ...chain.members];
  const testFunction = links.findIndex((link) => request.modifier.roots.has(link.name));
  return testFunction === -1
    ? undefined
    : links.slice(testFunction + 1).find((link) => request.modifier.members.has(link.name));
};

const observeModifier = (request: {
  readonly context: RuleContext;
  readonly modifier: TestModifier;
}): SiteObservers => ({
  calls: (node) => {
    const loc = modifiedLink({ callee: node.callee, modifier: request.modifier })?.node.loc;
    if (loc === undefined || loc === null) return;
    request.context.report({ loc, messageId: "modifiedTest" });
  },
});

const focusedRule = (modifier: TestModifier) =>
  siteRule({
    meta: {
      type: "problem",
      docs: { description: "Disallow focused tests" },
      schema: [],
      messages: { modifiedTest: "remove the focus so every test runs." },
    },
    observe: (context) => observeModifier({ context, modifier }),
  });

const skippedRule = (request: {
  readonly defaultModifier: TestModifier;
  readonly byOption: ReadonlyMap<string, TestModifier>;
}) =>
  siteRule({
    meta: {
      type: "problem",
      docs: { description: "Disallow skipped tests" },
      schema: [{ enum: [...request.byOption.keys()] }],
      messages: { modifiedTest: "remove the skip so the test runs, or delete the test." },
    },
    observe: (context) => {
      const [option]: readonly unknown[] = context.options;
      const selected = typeof option === "string" ? request.byOption.get(option) : undefined;
      return observeModifier({ context, modifier: selected ?? request.defaultModifier });
    },
  });

const focusedTests = focusedRule(FOCUSED);

const skippedTests = skippedRule({
  defaultModifier: SKIPPED,
  byOption: new Map([[CONDITIONAL_AND_TODO, EXTENDED_SKIPS]]),
});

export default {
  meta: { name: "hone-test-modifiers", version: "0.0.0-local" },
  rules: { "focused-tests": focusedTests, "skipped-tests": skippedTests },
};
