import { moduleExtensionOf } from "../../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { TypeNeed } from "../../../../../domain/runner/type-need.ts";
import type { AssessingRun } from "../../../../../domain/settings/assessment.ts";
import { installFormOf } from "../../../../node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import {
  createDefaultPackageLocationPort,
  type PackageLocationPort,
} from "../../../../node/modules/package-location-port.ts";
import {
  loadReadTsconfig,
  type ReadTsconfig,
} from "../../../protocol/toolchain/typescript-compiler.ts";
import { createRunTypedOxlint, NOTHING_TYPED, type RunTypedOxlint } from "./typed-oxlint.ts";

export type LoadTypedOxlint = (request: {
  readonly installRoot: AbsolutePath;
  readonly typeNeed: TypeNeed;
  readonly typedChecks: AssessingRun | undefined;
}) => Promise<Result<RunTypedOxlint, RunnerFailure>>;

const RUNS_NOTHING_TYPED: Result<RunTypedOxlint, RunnerFailure> = {
  outcome: "ok",
  value: () => NOTHING_TYPED,
};

const LEAVES_TYPES_UNREAD: Result<RunTypedOxlint, RunnerFailure> = {
  outcome: "ok",
  value: ({ sources }) => ({
    outcome: "ok",
    value: {
      sites: [],
      unread: sources.map(({ file }) => file),
      withoutTypes: [],
      looselyTyped: [],
    },
  }),
};

export const createLoadTypedOxlint =
  (ports: {
    readonly packageLocation: (options: { readonly installRoot: string }) => PackageLocationPort;
    readonly modules: ModuleLoaderPort;
  }): LoadTypedOxlint =>
  async ({ installRoot, typeNeed, typedChecks }) => {
    if (typedChecks === "elsewhere") return LEAVES_TYPES_UNREAD;
    if (typeNeed === "needs-no-types") return RUNS_NOTHING_TYPED;
    const readTsconfig = await loadReadTsconfig({
      location: ports.packageLocation({ installRoot }),
      modules: ports.modules,
    });
    return readTsconfig.outcome === "failed"
      ? readTsconfig
      : { outcome: "ok", value: createRunTypedOxlint({ readTsconfig: readTsconfig.value }) };
  };

const defaultPorts = {
  packageLocation: ({ installRoot }: { readonly installRoot: string }) =>
    createDefaultPackageLocationPort({
      installRoot,
      installForm: installFormOf({
        moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
      }),
    }),
  modules: createDefaultModuleLoaderPort({}),
};

export type LoadProjectionReader = (
  installRoot: AbsolutePath,
) => Promise<Result<ReadTsconfig, RunnerFailure>>;

export const loadProjectionReader: LoadProjectionReader = (installRoot) =>
  loadReadTsconfig({
    location: defaultPorts.packageLocation({ installRoot }),
    modules: defaultPorts.modules,
  });

export const loadTypedOxlint = createLoadTypedOxlint(defaultPorts);
