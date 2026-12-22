import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../node/path-port.ts";
import type { ExecutionSession } from "../../../node/process/execution-session.ts";
import { createMeasurementSessions } from "./measurement-sessions.ts";

describe("createMeasurementSessions", () => {
  it("asks the session it opened again while nothing in the repository was written", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ask = vi
      .fn<ExecutionSession["ask"]>()
      .mockResolvedValue({ outcome: "ok", value: { reply: "measured", stderr: "" } });
    const close = vi.fn<ExecutionSession["close"]>();
    const open = vi
      .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
      .mockReturnValue({ ask, close });
    const sessions = createMeasurementSessions({
      open,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    const first = await sessions.ask({
      arguments: ["/entry.js", "/repo"],
      repoRoot: repoRoot.value,
      text: "one",
    });
    const second = await sessions.ask({
      arguments: ["/entry.js", "/repo"],
      repoRoot: repoRoot.value,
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
    { written: "/repo/hone.config.json" },
    { written: "/repo/eslint.config.mjs" },
    { written: "/repo/config/rules.yaml" },
    { written: "/repo/generated/fixtures/shared.cjs" },
    { written: "/repo/hone-records.config.mjs" },
  ])(
    "closes the session after a write to $written, and opens a fresh one for the next ask",
    async ({ written }) => {
      const repoRoot = createAbsoluteRoot("/repo");
      assert(repoRoot.outcome === "ok");
      const staleAsk = vi.fn<ExecutionSession["ask"]>();
      const staleClose = vi.fn<ExecutionSession["close"]>();
      const freshAsk = vi.fn<ExecutionSession["ask"]>();
      const open = vi
        .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
        .mockReturnValueOnce({ ask: staleAsk, close: staleClose })
        .mockReturnValueOnce({ ask: freshAsk, close: vi.fn() });
      const sessions = createMeasurementSessions({
        open,
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      });
      const asked = { arguments: ["/entry.js", "/repo"], repoRoot: repoRoot.value };

      await sessions.ask({ ...asked, text: "one" });
      sessions.closeReaching({ path: written });
      await sessions.ask({ ...asked, text: "two" });
      await sessions.ask({ ...asked, text: "three" });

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

  it.each([
    { written: "/repo/hone-records/debt/loop-keyword.json" },
    { written: "/elsewhere/hone.config.json" },
    { written: "/repo-scratch/eslint.config.mjs" },
  ])("keeps the session after a write to $written", async ({ written }) => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ask = vi.fn<ExecutionSession["ask"]>();
    const close = vi.fn<ExecutionSession["close"]>();
    const open = vi
      .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
      .mockReturnValue({ ask, close });
    const sessions = createMeasurementSessions({
      open,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });
    const asked = { arguments: ["/entry.js", "/repo"], repoRoot: repoRoot.value };

    await sessions.ask({ ...asked, text: "one" });
    sessions.closeReaching({ path: written });
    await sessions.ask({ ...asked, text: "two" });

    expect({ opened: open.mock.calls, asked: ask.mock.calls, closed: close.mock.calls }).toEqual({
      opened: [[{ arguments: ["/entry.js", "/repo"] }]],
      asked: [[{ text: "one" }], [{ text: "two" }]],
      closed: [],
    });
  });

  it("keeps one session for each repository, closes only the one a write reaches, and closes them all when closed", async () => {
    const roots = everyOk({ entries: ["/a", "/b"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [a, b] = roots.value;
    const firstAsk = vi.fn<ExecutionSession["ask"]>();
    const firstClose = vi.fn<ExecutionSession["close"]>();
    const secondClose = vi.fn<ExecutionSession["close"]>();
    const thirdClose = vi.fn<ExecutionSession["close"]>();
    const open = vi
      .fn<(request: { readonly arguments: readonly string[] }) => ExecutionSession>()
      .mockReturnValueOnce({ ask: firstAsk, close: firstClose })
      .mockReturnValueOnce({ ask: vi.fn<ExecutionSession["ask"]>(), close: secondClose })
      .mockReturnValueOnce({ ask: vi.fn<ExecutionSession["ask"]>(), close: thirdClose });
    const sessions = createMeasurementSessions({
      open,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    await sessions.ask({ arguments: ["/entry.js", "/a"], repoRoot: a, text: "a" });
    await sessions.ask({ arguments: ["/entry.js", "/b"], repoRoot: b, text: "b" });
    await sessions.ask({ arguments: ["/entry.js", "/a"], repoRoot: a, text: "a again" });
    sessions.closeReaching({ path: "/b/hone.config.json" });
    await sessions.ask({ arguments: ["/entry.js", "/b"], repoRoot: b, text: "b again" });
    sessions.close();

    expect({
      opened: open.mock.calls,
      firstAsked: firstAsk.mock.calls,
      closed: [firstClose.mock.calls, secondClose.mock.calls, thirdClose.mock.calls],
    }).toEqual({
      opened: [
        [{ arguments: ["/entry.js", "/a"] }],
        [{ arguments: ["/entry.js", "/b"] }],
        [{ arguments: ["/entry.js", "/b"] }],
      ],
      firstAsked: [[{ text: "a" }], [{ text: "a again" }]],
      closed: [[[]], [[]], [[]]],
    });
  });
});
