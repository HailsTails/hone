import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { TypeScriptParsePort } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import { createBoundResults, type UnboundSite } from "./bound-result.ts";

const USAGE = "usage: bound-result <test file>...\n";

type FileOutcome = { readonly lines: readonly string[]; readonly outcome: "written" | "failed" };

const mapUnboundToLine = (request: { readonly path: string; readonly site: UnboundSite }): string =>
  `${request.path}:${request.site.line} ${request.site.reason}`;

const createFileOutcome = (request: {
  readonly files: FileTextPort;
  readonly parsePort: TypeScriptParsePort;
  readonly path: string;
}): FileOutcome => {
  const { files, parsePort, path } = request;
  const read = files.read({ path });
  if (read.outcome === "failed")
    return { lines: [`${path} ${read.error.detail.text}`], outcome: "failed" };
  const bound = createBoundResults({ parsePort, fileName: path, text: read.value });
  const written = files.write({ path, text: bound.text });
  return written.outcome === "failed"
    ? { lines: [`${path} ${written.error.detail.text}`], outcome: "failed" }
    : { lines: bound.unbound.map((site) => mapUnboundToLine({ path, site })), outcome: "written" };
};

export const runBoundResultRecipe = (request: {
  readonly process: ProcessPort;
  readonly files: FileTextPort;
  readonly parsePort: TypeScriptParsePort;
}): void => {
  const paths = request.process.arguments;
  if (paths.length === 0) {
    request.process.writeError({ text: USAGE });
    request.process.exitWith({ code: 2 });
    return;
  }
  const outcomes = paths.map((path) =>
    createFileOutcome({ files: request.files, parsePort: request.parsePort, path }),
  );
  const lines = outcomes.flatMap((outcome) => outcome.lines);
  request.process.writeOut({ text: lines.map((line) => `${line}\n`).join("") });
  request.process.exitWith({ code: outcomes.some(({ outcome }) => outcome === "failed") ? 1 : 0 });
};
