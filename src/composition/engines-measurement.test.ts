import { describe, expect, it, vi } from "vitest";

import type { ReplyPort } from "../application/ports/host/reply-port.ts";
import type { RequestLinesPort } from "../application/ports/host/request-lines-port.ts";
import { runMeasurementProcess } from "./engines-measurement.ts";

describe("runMeasurementProcess", () => {
  it("measures the repository in this process, replying why an absent one could not load", async () => {
    const request: RequestLinesPort = {
      read: vi
        .fn<RequestLinesPort["read"]>()
        .mockResolvedValueOnce({
          kind: "line",
          line: '{"tracked":[],"unchecked":[],"declaredConfigRoots":[]}',
        })
        .mockResolvedValue({ kind: "ended" }),
    };
    const write = vi.fn<ReplyPort["write"]>();
    const reply: ReplyPort = { write };

    await runMeasurementProcess({
      process: { arguments: [`${import.meta.dirname}/../..`, "/absent-repository"] },
      request,
      reply,
      moduleUrl: import.meta.resolve("../hone.ts"),
    });

    expect(write.mock.calls).toEqual([
      [
        {
          text: '{"outcome":"not-loaded","failure":{"context":"shared","failure":{"kind":"config-absent","repo":"/absent-repository"}}}\n',
        },
      ],
    ]);
  });
});
