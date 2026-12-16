import type { InstallForm } from "../../../../node/modules/install-layout.ts";
import { createDefaultPackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import type { PeerToolchain } from "../../../protocol/toolchain/toolchain-requirement.ts";
import { reusedEslintRules } from "./reused-eslint-rules.ts";
import type { ReusedRuleModules } from "./reused-rule-sources.ts";

export const installedReusedRuleModules: ReusedRuleModules = {
  eslintRules: () => Promise.resolve(reusedEslintRules),
  typescriptEslintPlugin: () => import("@typescript-eslint/eslint-plugin"),
};

export const createInstalledReusedRulePeers = (options: {
  readonly installRoot: string;
  readonly installForm: InstallForm;
}): PeerToolchain<ReusedRuleModules> => ({
  location: createDefaultPackageLocationPort(options),
  modules: installedReusedRuleModules,
});
