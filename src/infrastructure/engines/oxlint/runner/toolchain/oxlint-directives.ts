import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { createSlashedPath } from "../../../protocol/toolchain/slashed-path.ts";
import { runOxlintProcess, type Diagnostic, type OxlintInvocation } from "./oxlint-diagnostics.ts";
import { createOxlintText } from "./oxlint-text.ts";

const disableMarker = /(?:oxlint|eslint)-disable/u;
export const OXLINT_DIRECTIVE_OPTIONS = ["--report-unused-disable-directives"];

export type DisableDirective = {
  readonly fileName: string;
  readonly line: number;
  readonly text: string;
};

type DirectiveRange = DisableDirective & {
  readonly source: Buffer;
  readonly start: number;
  readonly end: number;
};

const mapDiagnosticToDirective = (request: {
  readonly diagnostic: Diagnostic;
  readonly sources: ReadonlyMap<string, Buffer>;
}): Result<DirectiveRange, RunnerFailure> => {
  const { diagnostic } = request;
  const filename = createSlashedPath([diagnostic.filename]);
  const source = request.sources.get(filename);
  const span = diagnostic.labels[0]?.span;
  if (
    !/^Unused (?:eslint|oxlint)-disable directive/u.test(diagnostic.message) ||
    source === undefined ||
    span === undefined ||
    span.offset + span.length > source.length
  )
    return createToolFailure({
      fault: {
        kind: "oxlint-message-unplaced",
        file: filename,
        message: createOxlintText({ text: diagnostic.message }),
      },
    });
  const comment = source.subarray(span.offset, span.offset + span.length).toString();
  const marker = disableMarker.exec(comment);
  if (marker === null)
    return createToolFailure({ fault: { kind: "oxlint-directive-unknown", file: filename } });
  const start = span.offset + Buffer.byteLength(comment.slice(0, marker.index));
  return {
    outcome: "ok",
    value: {
      fileName: filename,
      line: span.line,
      text: comment,
      source,
      start,
      end: start + marker[0].length,
    },
  };
};

export const findDisableMarker = (source: string): RegExpExecArray | null =>
  disableMarker.exec(source);

type DisableInspection = OxlintInvocation & {
  readonly sources: ReadonlyMap<string, Buffer>;
};

export const createDisableInspection = (run: typeof runOxlintProcess) => {
  const inspect = (request: DisableInspection) => {
    const diagnostics = run({
      ...request,
      purpose: "directive-discovery",
      options: OXLINT_DIRECTIVE_OPTIONS,
      rules: 0,
    });
    if (diagnostics.outcome === "failed") return diagnostics;
    const directives = new Map(
      diagnostics.value.map((diagnostic) => [
        `${diagnostic.filename}:${diagnostic.labels[0]?.span.offset}`,
        diagnostic,
      ]),
    );
    return gatheredOutcomes({
      outcomes: [...directives.values()].map((diagnostic) =>
        listedOutcome({ outcome: mapDiagnosticToDirective({ ...request, diagnostic }) }),
      ),
    });
  };
  return {
    read: (request: DisableInspection): Result<readonly DisableDirective[], RunnerFailure> => {
      const inspected = inspect(request);
      return inspected.outcome === "failed"
        ? inspected
        : {
            outcome: "ok",
            value: inspected.value.map(({ fileName, line, text }) => ({ fileName, line, text })),
          };
    },
    createSourcesWithoutDisables: (
      request: DisableInspection,
    ): Result<ReadonlyMap<string, Buffer>, RunnerFailure> => {
      const updated = new Map<string, Buffer>();
      if (
        ![...request.sources.values()].some(
          (source) => findDisableMarker(source.toString()) !== null,
        )
      )
        return { outcome: "ok", value: updated };
      const inspected = inspect(request);
      if (inspected.outcome === "failed") return inspected;
      inspected.value.forEach(({ fileName, source, start, end }) => {
        const copy = updated.get(fileName) ?? Buffer.from(source);
        copy.fill(32, start, end);
        updated.set(fileName, copy);
      });
      return { outcome: "ok", value: updated };
    },
  };
};

export const disableInspection = createDisableInspection(runOxlintProcess);
