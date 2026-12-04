import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import { createDefaultScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { runBuildPackage } from "../packing/package-commands.ts";
import { createDefaultTypeScriptDeclarationPort } from "../type-declarations/typescript-declaration-port.ts";
import { createEsbuildBundlerPort } from "./esbuild-bundler-port.ts";
import { buildPackage } from "./package-build.ts";

const path = createDefaultPathPort({});
const fileText = createDefaultFileTextPort({});
const scratch = createDefaultScratchFilesPort({});
const bundler = createEsbuildBundlerPort({ path });
const declarations = createDefaultTypeScriptDeclarationPort({});

await runBuildPackage({
  process: createDefaultProcessPort({}),
  path,
  build: {
    run: ({ packageRoot, outputRoot }) =>
      buildPackage({
        ports: { path, fileText, scratch, bundler, declarations },
        packageRoot,
        outputRoot,
      }),
  },
  moduleUrl: import.meta.url,
});
