import { buildPackage, type PackageBuildPorts } from "../building/package-build.ts";
import type { PackageBuilderPort } from "./package-builder-port.ts";

export const createPackageBuilder = (request: {
  readonly ports: PackageBuildPorts;
}): PackageBuilderPort => ({
  run: ({ packageRoot, outputRoot }) =>
    buildPackage({ ports: request.ports, packageRoot, outputRoot }),
});
