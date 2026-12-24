import { describe, expect, it } from "vitest";

import { createDefaultExecutionPort } from "./execution-port.ts";

describe("createDefaultExecutionPort over a real Node child", () => {
  it("hands stdin over as UTF-8 and keeps each output byte that is not UTF-8 as an escaped byte", () => {
    const execution = createDefaultExecutionPort({
      policy: {
        executable: "node",
        environment: ({ ambient }) => ambient,
        timeoutMilliseconds: 60000,
        maximumOutputBytes: 1048576,
        stdout: "captured",
        replyPipe: "none",
      },
    });

    const ran = execution.run({
      arguments: [
        "-e",
        "process.stdin.pipe(process.stdout); process.stderr.write(Uint8Array.from([0x7a, 0xff]))",
      ],
      input: "café",
    });

    expect(ran).toEqual({ outcome: "ok", value: { status: 0, stdout: "café", stderr: "z\uDCFF" } });
  });
});
