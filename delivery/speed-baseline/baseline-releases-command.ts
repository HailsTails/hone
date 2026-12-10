import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { runBaselineReleases } from "./baseline-releases.ts";

runBaselineReleases({ process: createDefaultProcessPort({}) });
