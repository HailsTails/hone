import type { PackageBuilderPort } from "../packing/package-builder-port.ts";
import { createDefaultTypeScriptDeclarationPort } from "../type-declarations/typescript-declaration-port.ts";
import { createEsbuildBundlerPort } from "./esbuild-bundler-port.ts";
import { createPublishedPackagePorts, type PackageBuildPorts } from "./package-build.ts";
import { writePublishedPackage } from "./published-package.ts";

export const createDefaultPackageBuilder = (
  request: Pick<PackageBuildPorts, "path" | "fileText" | "scratch">,
): PackageBuilderPort => {
  const ports = createPublishedPackagePorts({
    ports: {
      ...request,
      bundler: createEsbuildBundlerPort({ path: request.path }),
      declarations: createDefaultTypeScriptDeclarationPort(),
    },
  });
  return {
    run: (request) => writePublishedPackage({ ports, ...request }),
  };
};
