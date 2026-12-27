import { describe, expect, it, vi } from "vitest";

import type { ReplyPort } from "../application/ports/host/reply-port.ts";
import type { RequestPort } from "../application/ports/host/request-port.ts";
import { runMeasurementProcess } from "./engines-measurement.ts";

describe("runMeasurementProcess", () => {
  it("measures the repository in this process, replying why an absent one could not load", async () => {
    const request: RequestPort = {
      read: vi
        .fn<RequestPort["read"]>()
        .mockReturnValue('{"tracked":[],"unchecked":[],"declaredConfigRoots":[]}'),
    };
    const reply: ReplyPort = { write: vi.fn<ReplyPort["write"]>() };

    await runMeasurementProcess({
      process: { arguments: [`${import.meta.dirname}/../..`, "/absent-repository"] },
      request,
      reply,
      moduleUrl: import.meta.resolve("../hone.ts"),
    });
    const replies = vi.mocked(reply.write).mock.calls;

    expect(replies).toEqual([
      [
        {
          text: '{"outcome":"not-loaded","failure":{"context":"settings","failure":{"kind":"config-absent","repo":"/absent-repository"}}}',
        },
      ],
    ]);
  });
});
