import { moduleExtensionOf } from "../../../../application/ports/host/module-extension.ts";
import { createDefaultFileRemovalPort } from "../../../node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { installFormOf } from "../../../node/modules/install-layout.ts";
import { mapEntryToInstallRoot } from "../../../node/modules/install-root.ts";
import { createDefaultModuleLoaderPort } from "../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { mapCheckRuleToVersionOneRuleId } from "../../../upgrade/eslint-projection/version-one-plugins.ts";
import { mapRootResolutionToToolchainLoad } from "../../protocol/toolchain/toolchain-load.ts";
import { createEslintRunnerModule } from "./eslint-runner-module.ts";
import { createEslintProjectionFiles } from "./projection/projection-kinds.ts";
import { defaultEslintToolchainPeers, loadEslintToolchain } from "./toolchain/eslint-toolchain.ts";
import { createDeferredReusedRuleSourcesPort } from "./toolchain/reused-rule-sources.ts";

const peers = mapRootResolutionToToolchainLoad({
  installRoot: mapEntryToInstallRoot({
    path: createDefaultPathPort({}),
    moduleUrl: import.meta.url,
    entry: "runner",
  }),
  load: (installRoot) =>
    Promise.resolve({
      outcome: "ok",
      value: defaultEslintToolchainPeers({
        installRoot,
        installForm: installFormOf({
          moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
        }),
      }),
    }),
});

export const { namedChecksRunner, namedConfigurationRun, projectionSteps } =
  createEslintRunnerModule({
    toolchain: peers.then((loaded) =>
      loaded.outcome === "failed" ? loaded : loadEslintToolchain({ peers: loaded.value }),
    ),
    reusedRuleSources: createDeferredReusedRuleSourcesPort({ peers }),
    projectionFiles: createEslintProjectionFiles(),
    platform: {
      fileText: createDefaultFileTextPort({}),
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: createDefaultModuleLoaderPort({}),
      path: createDefaultPathPort({}),
      moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
      readReplacedRuleId: mapCheckRuleToVersionOneRuleId,
    },
  });

export { mapLandingToEslintDirectives } from "./lint-findings/landing-directives.ts";
