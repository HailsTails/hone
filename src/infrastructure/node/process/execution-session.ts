import type { Result } from "../../../domain/result.ts";
import { mapChunkToLines } from "./text-lines.ts";

export type SessionEvents = {
  readonly replied: (request: { readonly chunk: string }) => void;
  readonly erred: (request: { readonly chunk: string }) => void;
  readonly ended: (request: { readonly detail: string }) => void;
};

export type SessionChannel = {
  readonly send: (request: { readonly text: string }) => void;
  readonly hold: () => void;
  readonly release: () => void;
  readonly close: () => void;
};

export type SessionLaunch = (request: {
  readonly arguments: readonly string[];
  readonly events: SessionEvents;
}) => SessionChannel;

export type SessionAnswer = { readonly reply: string; readonly stderr: string };

export type SessionFailure = { readonly detail: string; readonly stderr: string };

export type SessionAsked = Result<SessionAnswer, SessionFailure>;

export type ExecutionSession = {
  readonly ask: (request: { readonly text: string }) => Promise<SessionAsked>;
  readonly close: () => void;
};

type Waiting = (asked: SessionAsked) => void;

export const createExecutionSession = (options: {
  readonly launch: SessionLaunch;
  readonly arguments: readonly string[];
  readonly maximumReplyLength: number;
}): ExecutionSession => {
  const waiting: Waiting[] = [];
  const pending: string[] = [];
  const errors: string[] = [];
  const endings: string[] = [];
  const launched: SessionChannel[] = [];
  const end = (request: { readonly detail: string }) => {
    endings.push(request.detail);
    const stderr = errors.join("");
    waiting
      .splice(0)
      .forEach((answer) =>
        answer({ outcome: "failed", error: { detail: request.detail, stderr } }),
      );
    launched.forEach((opened) => opened.release());
  };
  const channel = options.launch({
    arguments: options.arguments,
    events: {
      replied: ({ chunk }) => {
        const split = mapChunkToLines({ pending: pending.join(""), chunk });
        pending.splice(0, pending.length, split.pending);
        split.lines.forEach((reply) => {
          const stderr = errors.splice(0).join("");
          waiting.shift()?.({ outcome: "ok", value: { reply, stderr } });
        });
        if (waiting.length === 0) {
          channel.release();
        }
        if (split.pending.length > options.maximumReplyLength) {
          end({ detail: `the reply passed ${options.maximumReplyLength} characters` });
          channel.close();
        }
      },
      erred: ({ chunk }) => {
        errors.push(chunk);
      },
      ended: end,
    },
  });
  launched.push(channel);
  channel.release();
  return {
    ask: ({ text }) => {
      const [ending] = endings;
      if (ending !== undefined) {
        return Promise.resolve({
          outcome: "failed",
          error: { detail: ending, stderr: errors.join("") },
        });
      }
      return new Promise<SessionAsked>((answer) => {
        waiting.push(answer);
        channel.hold();
        channel.send({ text: `${text}\n` });
      });
    },
    close: () => {
      end({ detail: "the session was closed" });
      channel.close();
    },
  };
};
