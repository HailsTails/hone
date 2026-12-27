import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import { createDefaultCommandRunPort } from "../../install-proof/command-run-port.ts";
import { createDefaultScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { createDefaultPackageBuilder } from "../building/default-package-builder.ts";
import { runPackPackage } from "./package-commands.ts";
import { createPackagePacker } from "./package-packer.ts";

const path = createDefaultPathPort({});
const fileText = createDefaultFileTextPort({});
const scratch = createDefaultScratchFilesPort();

await runPackPackage({
  process: createDefaultProcessPort({}),
  path,
  scratch,
  packer: createPackagePacker({
    path,
    scratch,
    commands: createDefaultCommandRunPort(),
    build: createDefaultPackageBuilder({ path, fileText, scratch }),
  }),
  moduleUrl: import.meta.url,
});
