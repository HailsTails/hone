import { describe, expect, it, vi } from "vitest";

import type { ExecutionSession } from "../../../node/process/execution-session.ts";
import { createMeasurementSessions } from "./measurement-sessions.ts";

describe("createMeasurementSessions", () => {
  it("asks the session it opened again while the arguments and module texts are the same", async () => {
    const ask = vi
      .fn<ExecutionSession["ask"]>()
      .mockResolvedValue({ outcome: "ok", value: { reply: "measured", stderr: "" } });
    const close = vi.fn<ExecutionSession["close"]>();
    const session: ExecutionSession = { ask, close };
    const open = vi
      .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
      .mockReturnValue(session);
    const sessions = createMeasurementSessions({ open });

    const first = await sessions.ask({
      arguments: ["/entry.js", "/repo"],
      modules: new Map([["hone.eslint.mjs", "export default [];"]]),
      text: "one",
    });
    const second = await sessions.ask({
      arguments: ["/entry.js", "/repo"],
      modules: new Map([["hone.eslint.mjs", "export default [];"]]),
      text: "two",
    });

    expect({
      answers: [first, second],
      opened: open.mock.calls,
      asked: ask.mock.calls,
      closed: close.mock.calls,
    }).toEqual({
      answers: [
        { outcome: "ok", value: { reply: "measured", stderr: "" } },
        { outcome: "ok", value: { reply: "measured", stderr: "" } },
      ],
      opened: [[{ arguments: ["/entry.js", "/repo"] }]],
      asked: [[{ text: "one" }], [{ text: "two" }]],
      closed: [],
    });
  });

  it.each([
    {
      named: "a module's text changed",
      later: new Map([["hone.eslint.mjs", "export default [{}];"]]),
    },
    {
      named: "a module was added",
      later: new Map([
        ["hone.eslint.mjs", "export default [];"],
        ["eslint.config.mjs", "export { default } from './hone.eslint.mjs';"],
      ]),
    },
    { named: "a module was removed", later: new Map<string, string>() },
  ])(
    "closes the session and opens a fresh one, then asks that one again, when $named",
    async ({ later }) => {
      const staleAsk = vi.fn<ExecutionSession["ask"]>();
      const staleClose = vi.fn<ExecutionSession["close"]>();
      const freshAsk = vi.fn<ExecutionSession["ask"]>();
      const open = vi
        .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
        .mockReturnValueOnce({ ask: staleAsk, close: staleClose })
        .mockReturnValueOnce({ ask: freshAsk, close: vi.fn() });
      const sessions = createMeasurementSessions({ open });

      await sessions.ask({
        arguments: ["/entry.js", "/repo"],
        modules: new Map([["hone.eslint.mjs", "export default [];"]]),
        text: "one",
      });
      await sessions.ask({ arguments: ["/entry.js", "/repo"], modules: later, text: "two" });
      await sessions.ask({ arguments: ["/entry.js", "/repo"], modules: later, text: "three" });

      expect({
        opened: open.mock.calls,
        staleAsked: staleAsk.mock.calls,
        staleClosed: staleClose.mock.calls,
        freshAsked: freshAsk.mock.calls,
      }).toEqual({
        opened: [[{ arguments: ["/entry.js", "/repo"] }], [{ arguments: ["/entry.js", "/repo"] }]],
        staleAsked: [[{ text: "one" }]],
        staleClosed: [[]],
        freshAsked: [[{ text: "two" }], [{ text: "three" }]],
      });
    },
  );

  it("keeps one session for each repository, and closes them all when closed", async () => {
    const firstAsk = vi.fn<ExecutionSession["ask"]>();
    const firstClose = vi.fn<ExecutionSession["close"]>();
    const secondClose = vi.fn<ExecutionSession["close"]>();
    const open = vi
      .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
      .mockReturnValueOnce({ ask: firstAsk, close: firstClose })
      .mockReturnValueOnce({ ask: vi.fn<ExecutionSession["ask"]>(), close: secondClose });
    const sessions = createMeasurementSessions({ open });
    const modules = new Map([["hone.eslint.mjs", "export default [];"]]);

    await sessions.ask({ arguments: ["/entry.js", "/a"], modules, text: "a" });
    await sessions.ask({ arguments: ["/entry.js", "/b"], modules, text: "b" });
    await sessions.ask({ arguments: ["/entry.js", "/a"], modules, text: "a again" });
    sessions.close();

    expect({
      opened: open.mock.calls,
      firstAsked: firstAsk.mock.calls,
      closed: [firstClose.mock.calls, secondClose.mock.calls],
    }).toEqual({
      opened: [[{ arguments: ["/entry.js", "/a"] }], [{ arguments: ["/entry.js", "/b"] }]],
      firstAsked: [[{ text: "a" }], [{ text: "a again" }]],
      closed: [[[]], [[]]],
    });
  });
});
