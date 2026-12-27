import { z } from "zod";

import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import type { OxlintOutput } from "../../../../../domain/runner/runner-result-types.ts";
import { mapSourceToLines } from "../../../../../domain/source-lines.ts";
import { readDocumentFields } from "../../../../content-files/document-fields.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { createSlashedPath } from "../../../protocol/toolchain/slashed-path.ts";
import { createOxlintProcessPrefix, runOxlintCommand } from "./oxlint-command.ts";
import { createOxlintText } from "./oxlint-text.ts";

const spanSchema = z.object({
  offset: z.number().int().nonnegative(),
  length: z.number().int().nonnegative(),
  line: z.number().int().positive(),
});

const diagnosticSchema = z.object({
  filename: z.string(),
  message: z.string(),
  code: z.string().optional(),
  help: z.string().optional(),
  labels: z.array(z.object({ span: spanSchema })),
});

const outputSchema = z.object({
  diagnostics: z.array(diagnosticSchema.partial({ filename: true })),
  ["number_of_files"]: z.number(),
  ["number_of_rules"]: z.number(),
});

export type Diagnostic = z.output<typeof diagnosticSchema>;

export type OxlintSite = {
  readonly rule: string;
  readonly index: number;
  readonly line: number;
  readonly column: number;
  readonly spanText: string;
};

export type OxlintInvocation = {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly config: string;
  readonly targets: readonly string[];
  readonly files: readonly string[];
};

type DiagnosticPurpose = "lint" | "raw-measurement" | "directive-discovery";

type DiagnosticOutput = Omit<z.output<typeof outputSchema>, "diagnostics"> & {
  readonly diagnostics: readonly Diagnostic[];
};

export const readOxlintJson = (request: {
  readonly text: string;
  readonly output: OxlintOutput;
}): Result<unknown, RunnerFailure> => {
  const document = mapTextToJson(request);
  if (document.outcome === "ok") return document;
  const text = request.text.trim().slice(0, 2000);
  return createToolFailure({
    fault:
      text === ""
        ? { kind: "oxlint-output-empty", output: request.output }
        : createOxlintText({ text }),
  });
};

export const readOxlintDiagnostics = (request: {
  readonly text: string;
  readonly purpose: DiagnosticPurpose;
}): Result<DiagnosticOutput, RunnerFailure> => {
  const { text, purpose } = request;
  const document = readOxlintJson({ text, output: "diagnostics" });
  if (document.outcome === "failed") return document;
  const read = readDocumentFields({ schema: outputSchema, document: document.value });
  if (read.outcome === "failed")
    return createToolFailure({
      fault: { kind: "oxlint-output-refused", output: "diagnostics", fields: read.error },
    });
  const diagnostics = gatheredOutcomes({
    outcomes: read.value.diagnostics.map(
      (diagnostic): Result<readonly Diagnostic[], RunnerFailure> => {
        const { filename, code, labels, message } = diagnostic;
        if (filename === undefined)
          return createToolFailure({ fault: createOxlintText({ text: message }) });
        if (
          filename === "" &&
          code === undefined &&
          labels.length === 0 &&
          (message === "There are new violations not covered by the suppressions file." ||
            (purpose !== "lint" && message === "There are suppressions that do not occur anymore."))
        )
          return { outcome: "ok", value: [] };
        return { outcome: "ok", value: [{ ...diagnostic, filename }] };
      },
    ),
  });
  return diagnostics.outcome === "failed"
    ? diagnostics
    : { outcome: "ok", value: { ...read.value, diagnostics: diagnostics.value } };
};

export const runOxlintProcess = (
  request: OxlintInvocation & {
    readonly options: readonly string[];
    readonly rules: number;
    readonly purpose: "lint" | "directive-discovery";
  },
): Result<readonly Diagnostic[], RunnerFailure> => {
  const ran = runOxlintCommand({
    ...request,
    arguments: [...createOxlintProcessPrefix(request), ...request.targets],
  });
  if (ran.outcome === "failed") return ran;
  const output = readOxlintDiagnostics({ purpose: request.purpose, text: ran.value });
  if (output.outcome === "failed") return output;
  const { number_of_files, number_of_rules, diagnostics } = output.value;
  return number_of_files === request.files.length && number_of_rules === request.rules
    ? { outcome: "ok", value: diagnostics }
    : createToolFailure({ fault: { kind: "oxlint-request-unmeasured" } });
};

type OxlintSource = { readonly fileName: string; readonly source: string };

type DiagnosticsRequest<Source extends OxlintSource> = {
  readonly diagnostics: readonly Diagnostic[];
  readonly files: readonly string[];
  readonly sources: readonly Source[];
  readonly rules: readonly string[];
};

export const mapDiagnosticsToSites = (
  request: DiagnosticsRequest<OxlintSource>,
): Result<readonly OxlintSite[], RunnerFailure> =>
  mapDiagnosticSites({ ...request, mapSite: (site) => site });

export const mapDiagnosticSites = <Source extends OxlintSource, Site>(
  request: DiagnosticsRequest<Source> & {
    readonly mapSite: (site: OxlintSite, source: Source) => Site;
  },
): Result<readonly Site[], RunnerFailure> => {
  const sources = new Map(
    request.sources.map((source, index) => [request.files[index], { source, index }]),
  );
  return gatheredOutcomes({
    outcomes: request.diagnostics.map((diagnostic): Result<readonly Site[], RunnerFailure> => {
      const indexed = sources.get(createSlashedPath([diagnostic.filename]));
      const rule = request.rules.find((name) => diagnostic.code === name.replace("/", "(") + ")");
      const span = diagnostic.labels[0]?.span;
      if (rule === undefined || indexed === undefined || span === undefined) {
        return createToolFailure({
          fault: {
            kind: "oxlint-message-unplaced",
            file: indexed?.source.fileName ?? diagnostic.filename,
            message: createOxlintText({ text: diagnostic.message }),
          },
        });
      }
      const { source, index } = indexed;
      const bytes = Buffer.from(source.source);
      const prefix = bytes.subarray(0, span.offset).toString();
      const spanText = bytes.subarray(span.offset, span.offset + span.length).toString();
      const linePrefix = mapSourceToLines(prefix).at(-1) ?? "";
      return {
        outcome: "ok",
        value: [
          request.mapSite(
            { rule, index, line: span.line, column: linePrefix.length + 1, spanText },
            source,
          ),
        ],
      };
    }),
  });
};
