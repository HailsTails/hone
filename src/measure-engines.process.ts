import { runMeasurementProcess } from "./composition/engines-measurement.ts";
import { createDefaultProcessPort } from "./infrastructure/node/process/process-port.ts";
import { createDefaultReplyPort } from "./infrastructure/node/process/reply-port.ts";
import { createDefaultRequestLinesPort } from "./infrastructure/node/process/request-lines-port.ts";

await runMeasurementProcess({
  process: createDefaultProcessPort({}),
  request: createDefaultRequestLinesPort(),
  reply: createDefaultReplyPort(),
  moduleUrl: import.meta.url,
});
