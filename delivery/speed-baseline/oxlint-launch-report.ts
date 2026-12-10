import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { OXLINT_LAUNCHES_VARIABLE, writeOxlintLaunch } from "./oxlint-launch.ts";
import { createEnvironmentVariablePort, defaultRunningProcessSurface } from "./process-adapter.ts";

writeOxlintLaunch({
  script: defaultRunningProcessSurface.script,
  processId: defaultRunningProcessSurface.processId,
  launchesFolder: createEnvironmentVariablePort({
    processSurface: defaultRunningProcessSurface,
  }).read({ name: OXLINT_LAUNCHES_VARIABLE }),
  fileText: createDefaultFileTextPort({}),
  path: createDefaultPathPort({}),
  process: createDefaultProcessPort({}),
});
