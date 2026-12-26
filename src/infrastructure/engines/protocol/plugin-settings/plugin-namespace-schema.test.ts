import { expect, it } from "vitest";

import { pluginNamespaceSchema } from "./plugin-namespace-schema.ts";

it.each([
  { namespace: "team2-rules", accepted: true },
  { namespace: "team--rules", accepted: false },
  { namespace: "2team", accepted: false },
])("reads $namespace as a plugin namespace only when well formed", ({ namespace, accepted }) => {
  const parsed = pluginNamespaceSchema.safeParse(namespace);

  expect(parsed.success).toBe(accepted);
});
