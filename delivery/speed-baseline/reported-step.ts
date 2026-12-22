import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { ClockPort } from "./clock-port.ts";

export const runReportedStep = <Value>(request: {
  readonly clock: ClockPort;
  readonly process: Pick<ProcessPort, "writeError">;
  readonly step: string;
  readonly run: () => Value;
}): Value => {
  const started = request.clock.read();
  const stepped = request.run();
  const seconds = (request.clock.read() - started) / 1000;
  request.process.writeError({
    text: `speed-baseline: ${request.step} took ${seconds.toFixed(1)} s\n`,
  });
  return stepped;
};
