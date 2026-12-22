import { describe, expect, it, vi } from "vitest";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { ClockPort } from "./clock-port.ts";
import { runReportedStep } from "./reported-step.ts";

describe("runReportedStep", () => {
  it("runs the step, then writes one error line naming the step and its seconds, and gives the step's value", () => {
    const read = vi.fn<ClockPort["read"]>().mockReturnValueOnce(1_000).mockReturnValueOnce(181_234);
    const run = vi.fn<() => string>().mockReturnValue("measured");
    const writeError = vi.fn<ProcessPort["writeError"]>();

    const stepped = runReportedStep({
      clock: { read },
      process: { writeError },
      step: "head sample 1 of 5",
      run,
    });

    const [ran] = run.mock.invocationCallOrder;
    const [wrote] = writeError.mock.invocationCallOrder;
    expect({ stepped, written: writeError.mock.calls, ranFirst: ran < wrote }).toEqual({
      stepped: "measured",
      written: [
        [{ text: expect.stringMatching(/^speed-baseline: head sample 1 of 5 \D*180\.2 s\n$/u) }],
      ],
      ranFirst: true,
    });
  });
});
