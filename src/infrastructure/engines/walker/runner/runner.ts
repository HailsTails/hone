import { moduleExtensionOf } from "../../../../application/ports/host/module-extension.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
import { createDefaultEntryKindPort } from "../../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { installFormOf } from "../../../node/modules/install-layout.ts";
import { mapEntryToInstallRoot } from "../../../node/modules/install-root.ts";
import { createDefaultModuleLoaderPort } from "../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import type {
  TypeLanding,
  TypeLandingRequest,
} from "../../protocol/landing/landing-reading-types.ts";
import { toolchainBoundNamedChecksRunner } from "../../protocol/toolchain/toolchain-bound-runner.ts";
import { mapRootResolutionToToolchainLoad } from "../../protocol/toolchain/toolchain-load.ts";
import { createWalkerRunner } from "./create-walker-runner.ts";
import {
  createImportSpecifierSites,
  type ParseImportSpecifierSites,
} from "./import-specifier-sites.ts";
import { createLandingDirectivesReader } from "./pieces/landing-type-directives.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./toolchain/typescript-toolchain.ts";

const parsePort = mapRootResolutionToToolchainLoad({
  installRoot: mapEntryToInstallRoot({
    path: createDefaultPathPort({}),
    moduleUrl: import.meta.url,
    entry: "runner",
  }),
  load: (installRoot) =>
    loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot,
        installForm: installFormOf({
          moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
        }),
      }),
    }),
});

export const namedChecksRunner = toolchainBoundNamedChecksRunner({
  fileScope: "tracked",
  toolchain: parsePort,
  projectedKinds: ["inline-disable"],
  runnerOf: (parse) =>
    createWalkerRunner({
      fileText: createDefaultFileTextPort({}),
      modules: createDefaultModuleLoaderPort({}),
      path: createDefaultPathPort({}),
      parse,
      entryKind: createDefaultEntryKindPort({}),
    }),
});

export const loadImportSpecifierSites = (): Promise<
  Result<ParseImportSpecifierSites, RunnerFailures>
> =>
  parsePort.then((parse) =>
    parse.outcome === "failed"
      ? parse
      : { outcome: "ok", value: createImportSpecifierSites({ parse: parse.value }) },
  );

export const loadLandingDirectives = (request: {
  readonly bindings: readonly CheckBinding[];
}): Promise<Result<(request: TypeLandingRequest) => TypeLanding, RunnerFailures>> =>
  parsePort.then((parse) =>
    parse.outcome === "failed"
      ? parse
      : { outcome: "ok", value: createLandingDirectivesReader({ parse: parse.value, ...request }) },
  );
