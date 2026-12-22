import type {
  RequestLine,
  RequestLinesPort,
} from "../../../application/ports/host/request-lines-port.ts";
import { mapChunkToLines } from "./text-lines.ts";

type LineInput = AsyncIterable<string> & Pick<typeof process.stdin, "setEncoding">;

const ENDED: RequestLine = { kind: "ended" };

export const createRequestLinesPort = (options: {
  readonly input: LineInput;
}): RequestLinesPort => {
  options.input.setEncoding("utf8");
  const chunks = options.input[Symbol.asyncIterator]();
  const lines: string[] = [];
  const pending: string[] = [];
  const read = async (): Promise<RequestLine> => {
    const [line] = lines.splice(0, 1);
    if (line !== undefined) return { kind: "line", line };
    const next = await chunks.next();
    if (next.done === true) return ENDED;
    const split = mapChunkToLines({ pending: pending.join(""), chunk: next.value });
    pending.splice(0, pending.length, split.pending);
    lines.push(...split.lines);
    return read();
  };
  return { read };
};

export const createDefaultRequestLinesPort = (): RequestLinesPort =>
  createRequestLinesPort({ input: process.stdin });
