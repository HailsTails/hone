import { moduleExtensionOf } from "../../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { installFormOf } from "../../../../node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import {
  createDefaultPackageLocationPort,
  type PackageLocationPort,
} from "../../../../node/modules/package-location-port.ts";
import type { TypeNeed } from "../../../protocol/plugin-settings/naming-type-filter.ts";
import { createRunTypedOxlint, NOTHING_TYPED, type RunTypedOxlint } from "./typed-oxlint.ts";
import { loadReadTsconfig } from "./typescript-compiler.ts";

export type LoadTypedOxlint = (request: {
  readonly installRoot: AbsolutePath;
  readonly typeNeed: TypeNeed;
}) => Promise<Result<RunTypedOxlint, RunnerFailure>>;

const RUNS_NOTHING_TYPED: Result<RunTypedOxlint, RunnerFailure> = {
  outcome: "ok",
  value: () => NOTHING_TYPED,
};

export const createLoadTypedOxlint =
  (ports: {
    readonly packageLocation: (options: { readonly installRoot: string }) => PackageLocationPort;
    readonly modules: ModuleLoaderPort;
  }): LoadTypedOxlint =>
  async ({ installRoot, typeNeed }) => {
    if (typeNeed === "needs-no-types") return RUNS_NOTHING_TYPED;
    const readTsconfig = await loadReadTsconfig({
      location: ports.packageLocation({ installRoot }),
      modules: ports.modules,
    });
    return readTsconfig.outcome === "failed"
      ? readTsconfig
      : { outcome: "ok", value: createRunTypedOxlint({ readTsconfig: readTsconfig.value }) };
  };

export const loadTypedOxlint = createLoadTypedOxlint({
  packageLocation: ({ installRoot }) =>
    createDefaultPackageLocationPort({
      installRoot,
      installForm: installFormOf({
        moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
      }),
    }),
  modules: createDefaultModuleLoaderPort({}),
});
