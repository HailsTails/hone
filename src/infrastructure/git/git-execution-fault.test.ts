import { describe, expect, it } from "vitest";

import type { ExecutionFailure } from "../node/process/execution-port.ts";
import { mapExecutionFailureToFault } from "./git-execution-fault.ts";

const TERMINATED: ExecutionFailure = {
  kind: "terminated",
  detail: "git terminated by signal SIGKILL",
  stdout: "",
  stderr: "",
  code: undefined,
  signal: "SIGKILL",
};

describe("mapExecutionFailureToFault", () => {
  it("names the signal that ended git", () => {
    const fault = mapExecutionFailureToFault({ failure: TERMINATED });

    expect(fault).toEqual({ kind: "ended-by-signal", signal: "SIGKILL" });
  });

  it("keeps the detail when no signal is known", () => {
    const fault = mapExecutionFailureToFault({ failure: { ...TERMINATED, signal: undefined } });

    expect(fault).toEqual({ kind: "unconverted", text: "git terminated by signal SIGKILL" });
  });

  it("keeps the detail of a run stopped for another reason, though a signal ended it", () => {
    const fault = mapExecutionFailureToFault({
      failure: { ...TERMINATED, kind: "timed-out", detail: "git ran past 30 seconds" },
    });

    expect(fault).toEqual({ kind: "unconverted", text: "git ran past 30 seconds" });
  });
});
