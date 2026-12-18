import { describe, expect, it } from "vitest";

import {
  createInstalledReusedRulePeers,
  installedReusedRuleModules,
} from "./installed-reused-rules.ts";
import { reusedEslintRules } from "./reused-eslint-rules.ts";

describe("installedReusedRuleModules", () => {
  it("reads ESLint's core rules from the module a projection imports them from", async () => {
    const rules = await installedReusedRuleModules.eslintRules();

    expect(rules).toBe(reusedEslintRules);
  });

  it("loads the installed TypeScript ESLint plugin with its version", async () => {
    const loading = installedReusedRuleModules.typescriptEslintPlugin;

    const plugin = await loading();

    expect(plugin.default.meta.version).toMatch(/^8\./);
  });
});

describe("createInstalledReusedRulePeers", () => {
  it("locates the reused rules' peers from the install root, in its install form", () => {
    const options: Parameters<typeof createInstalledReusedRulePeers>[0] = {
      installRoot: "/repo/tools/hone",
      installForm: "package",
    };

    const peers = createInstalledReusedRulePeers(options);

    expect({
      installRoot: peers.location.installRoot,
      installForm: peers.location.installForm,
      modules: peers.modules,
    }).toEqual({ ...options, modules: installedReusedRuleModules });
  });
});
