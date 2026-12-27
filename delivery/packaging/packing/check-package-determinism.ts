import { createDefaultFileTextPort } from "../../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../../src/infrastructure/node/process/process-port.ts";
import { createDefaultCommandRunPort } from "../../install-proof/command-run-port.ts";
import { createDefaultScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { createDefaultPackageBuilder } from "../building/default-package-builder.ts";
import { runPackageDeterminism } from "./package-commands.ts";
import { createPackagePacker } from "./package-packer.ts";
import { createPackedBuildsComparison } from "./packed-builds-comparison.ts";

const path = createDefaultPathPort({});
const fileText = createDefaultFileTextPort({});
const scratch = createDefaultScratchFilesPort();

await runPackageDeterminism({
  process: createDefaultProcessPort({}),
  path,
  scratch,
  packer: createPackagePacker({
    path,
    scratch,
    commands: createDefaultCommandRunPort(),
    build: createDefaultPackageBuilder({ path, fileText, scratch }),
  }),
  compare: createPackedBuildsComparison({ path, fileText, scratch }),
  moduleUrl: import.meta.url,
});
