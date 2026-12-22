import { describe, expect, it, vi } from "vitest";

import {
  createExecutionSession,
  type SessionChannel,
  type SessionLaunch,
} from "./execution-session.ts";

describe("createExecutionSession", () => {
  it("launches once with its arguments and sends each ask as its own line", async () => {
    const send = vi.fn<SessionChannel["send"]>();
    const launch = vi
      .fn<SessionLaunch>()
      .mockReturnValue({ send, hold: vi.fn(), release: vi.fn(), close: vi.fn() });
    const session = createExecutionSession({
      launch,
      arguments: ["/install/entry.js", "/repo"],
      maximumReplyLength: 100,
    });
    const [[{ events }]] = launch.mock.calls;

    const first = session.ask({ text: "one" });
    events.erred({ chunk: "warn" });
    events.replied({ chunk: "fir" });
    events.replied({ chunk: "st\nsec" });
    const second = session.ask({ text: "two" });
    events.replied({ chunk: "ond\n" });
    const answers = await Promise.all([first, second]);

    expect({
      launched: launch.mock.calls,
      sent: send.mock.calls,
      answers,
    }).toEqual({
      launched: [[{ arguments: ["/install/entry.js", "/repo"], events: expect.any(Object) }]],
      sent: [[{ text: "one\n" }], [{ text: "two\n" }]],
      answers: [
        { outcome: "ok", value: { reply: "first", stderr: "warn" } },
        { outcome: "ok", value: { reply: "second", stderr: "" } },
      ],
    });
  });

  it("holds the channel while an ask waits, and releases it from launch and once nothing waits", async () => {
    const hold = vi.fn<SessionChannel["hold"]>();
    const release = vi.fn<SessionChannel["release"]>();
    const launch = vi.fn<SessionLaunch>().mockReturnValue({
      send: vi.fn(),
      hold,
      release,
      close: vi.fn(),
    });
    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 100 });
    const [[{ events }]] = launch.mock.calls;

    const first = session.ask({ text: "one" });
    const second = session.ask({ text: "two" });
    events.replied({ chunk: "first\n" });
    events.replied({ chunk: "second\n" });
    await Promise.all([first, second]);

    expect({ held: hold.mock.calls, released: release.mock.calls }).toEqual({
      held: [[], []],
      released: [[], []],
    });
  });

  it("answers two waiting asks from replies that arrive in one chunk", async () => {
    const launch = vi.fn<SessionLaunch>().mockReturnValue({
      send: vi.fn(),
      hold: vi.fn(),
      release: vi.fn(),
      close: vi.fn(),
    });
    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 100 });
    const [[{ events }]] = launch.mock.calls;

    const first = session.ask({ text: "one" });
    const second = session.ask({ text: "two" });
    events.replied({ chunk: "first\nsecond\n" });
    const answers = await Promise.all([first, second]);

    expect(answers).toEqual([
      { outcome: "ok", value: { reply: "first", stderr: "" } },
      { outcome: "ok", value: { reply: "second", stderr: "" } },
    ]);
  });

  it("answers a reply exactly as long as its limit", async () => {
    const close = vi.fn<SessionChannel["close"]>();
    const launch = vi
      .fn<SessionLaunch>()
      .mockReturnValue({ send: vi.fn(), hold: vi.fn(), release: vi.fn(), close });
    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 4 });
    const [[{ events }]] = launch.mock.calls;

    const waiting = session.ask({ text: "one" });
    events.replied({ chunk: "1234" });
    events.replied({ chunk: "\n" });
    const answer = await waiting;

    expect({ answer, closed: close.mock.calls }).toEqual({
      answer: { outcome: "ok", value: { reply: "1234", stderr: "" } },
      closed: [],
    });
  });

  it("releases the channel when an ask fails while its process lives on", async () => {
    const release = vi.fn<SessionChannel["release"]>();
    const launch = vi.fn<SessionLaunch>().mockReturnValue({
      send: vi.fn(),
      hold: vi.fn(),
      release,
      close: vi.fn(),
    });
    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 100 });
    const [[{ events }]] = launch.mock.calls;

    const waiting = session.ask({ text: "one" });
    events.ended({ detail: "write EPIPE" });
    await waiting;

    expect(release.mock.calls).toEqual([[], []]);
  });

  it("fails an ask with the reason, releasing the channel once, when the launch reports an end before it returns", async () => {
    const release = vi.fn<SessionChannel["release"]>();
    const channel: SessionChannel = { send: vi.fn(), hold: vi.fn(), release, close: vi.fn() };
    const launch: SessionLaunch = ({ events }) => {
      events.ended({ detail: "the process opened without its pipes" });
      return channel;
    };

    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 100 });
    const asked = await session.ask({ text: "one" });

    expect({ asked, released: release.mock.calls }).toEqual({
      asked: {
        outcome: "failed",
        error: { detail: "the process opened without its pipes", stderr: "" },
      },
      released: [[]],
    });
  });

  it("fails the waiting ask, and every later one, with the error output once the process ends", async () => {
    const launch = vi.fn<SessionLaunch>().mockReturnValue({
      send: vi.fn(),
      hold: vi.fn(),
      release: vi.fn(),
      close: vi.fn(),
    });
    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 100 });
    const [[{ events }]] = launch.mock.calls;

    const waiting = session.ask({ text: "one" });
    events.erred({ chunk: "TypeError: boom" });
    events.ended({ detail: "the process exited with status 1" });
    const answers = [await waiting, await session.ask({ text: "two" })];

    expect(answers).toEqual([
      {
        outcome: "failed",
        error: { detail: "the process exited with status 1", stderr: "TypeError: boom" },
      },
      {
        outcome: "failed",
        error: { detail: "the process exited with status 1", stderr: "TypeError: boom" },
      },
    ]);
  });

  it("fails the waiting ask and closes the channel when a reply grows past its limit", async () => {
    const close = vi.fn<SessionChannel["close"]>();
    const launch = vi
      .fn<SessionLaunch>()
      .mockReturnValue({ send: vi.fn(), hold: vi.fn(), release: vi.fn(), close });
    const session = createExecutionSession({ launch, arguments: [], maximumReplyLength: 4 });
    const [[{ events }]] = launch.mock.calls;

    const waiting = session.ask({ text: "one" });
    events.replied({ chunk: "12345" });
    const answer = await waiting;

    expect({ answer, closed: close.mock.calls }).toEqual({
      answer: { outcome: "failed", error: { detail: expect.any(String), stderr: "" } },
      closed: [[]],
    });
  });

  it("closes the channel and fails what still waits when the session is closed", async () => {
    const close = vi.fn<SessionChannel["close"]>();
    const session = createExecutionSession({
      launch: vi
        .fn<SessionLaunch>()
        .mockReturnValue({ send: vi.fn(), hold: vi.fn(), release: vi.fn(), close }),
      arguments: [],
      maximumReplyLength: 100,
    });

    const waiting = session.ask({ text: "one" });
    session.close();
    const answer = await waiting;

    expect({ answer, closed: close.mock.calls }).toEqual({
      answer: { outcome: "failed", error: { detail: expect.any(String), stderr: "" } },
      closed: [[]],
    });
  });
});
