import { moduleExtensionOf } from "../../../../application/ports/host/module-extension.ts";
import { mapEntryToInstallRoot } from "../../../command-line/installation/install-root.ts";
import { createDefaultFileRemovalPort } from "../../../node/file-system/file-removal-port.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { installFormOf } from "../../../node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import { mapRootResolutionToToolchainLoad } from "../../protocol/toolchain/toolchain-load.ts";
import { eslintRunnerModuleOver } from "./eslint-runner-module.ts";
import { defaultEslintToolchainPeers, loadEslintToolchain } from "./toolchain/eslint-toolchain.ts";

export const { namedChecksRunner, namedConfigurationRun, versionOneProjectionOver } =
  eslintRunnerModuleOver({
    toolchain: mapRootResolutionToToolchainLoad({
      installRoot: mapEntryToInstallRoot({
        path: createDefaultPathPort({}),
        moduleUrl: import.meta.url,
        entry: "runner",
      }),
      load: (installRoot) =>
        loadEslintToolchain({
          peers: defaultEslintToolchainPeers({
            installRoot,
            installForm: installFormOf({
              moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
            }),
          }),
        }),
    }),
    platform: {
      fileText: createDefaultFileTextPort({}),
      fileRemoval: createDefaultFileRemovalPort({}),
      modules: createDefaultModuleLoaderPort({}),
      path: createDefaultPathPort({}),
      moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
    },
  });
