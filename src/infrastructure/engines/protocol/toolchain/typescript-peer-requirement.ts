import { z } from "zod";

import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createDefaultModuleLoaderPort } from "../../../node/modules/module-loader-port.ts";
import {
  locateInstalledPackage,
  type PackageLocationPort,
} from "../../../node/modules/package-location-port.ts";
import type { ReleaseRange, ToolchainRequirement } from "./toolchain-requirement.ts";

export const TYPESCRIPT_REQUIREMENT: ToolchainRequirement = {
  packageName: "typescript",
  peer: "required",
  lines: [{ floor: "4.8.4", below: "7.0.0" }],
};

export const TYPESCRIPT_7_LINE: ReleaseRange = {
  packageName: TYPESCRIPT_REQUIREMENT.packageName,
  lines: [{ floor: "7.0.0", below: "8.0.0" }],
};

const versionModuleSchema = z.object({ default: z.object({ version: z.string() }) });

export type TypescriptVersionModule = z.output<typeof versionModuleSchema>;

type TypescriptPorts = {
  readonly locate: PackageLocationPort["locate"];
  readonly modules: ModuleLoaderPort;
};

export const createTypescriptModuleLoader =
  <Module>(
    request: TypescriptPorts & { readonly schema: z.ZodType<Module> },
  ): (() => Promise<Module>) =>
  () =>
    Promise.resolve()
      .then(() => request.locate({ packageName: TYPESCRIPT_REQUIREMENT.packageName }))
      .then((located) =>
        located.outcome === "failed"
          ? Promise.reject(new Error(located.error.detail))
          : request.modules.load({ path: located.value }),
      )
      .then((loaded) =>
        loaded.outcome === "failed"
          ? Promise.reject(new Error(loaded.error.detail))
          : request.schema.parse(loaded.value),
      );

export const createTypescriptLoader = (
  ports: TypescriptPorts,
): (() => Promise<TypescriptVersionModule>) =>
  createTypescriptModuleLoader({ ...ports, schema: versionModuleSchema });

export const loadInstalledTypescript = createTypescriptLoader({
  locate: locateInstalledPackage,
  modules: createDefaultModuleLoaderPort({}),
});
