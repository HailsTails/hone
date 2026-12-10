import { z } from "zod";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { createOxlintProcessPrefix, runOxlintCommand } from "./oxlint-command.ts";

const spanSchema = z.object({
  offset: z.number().int().nonnegative(),
  length: z.number().int().nonnegative(),
  line: z.number().int().positive(),
});

const diagnosticSchema = z.object({
  filename: z.string().optional(),
  message: z.string(),
  code: z.string().optional(),
  labels: z.array(z.object({ span: spanSchema })),
});

const outputSchema = z.object({
  diagnostics: z.array(diagnosticSchema),
  ["number_of_files"]: z.number(),
  ["number_of_rules"]: z.number(),
});

export type Diagnostic = z.output<typeof diagnosticSchema> & { filename: string };

export type OxlintSite = {
  readonly rule: string;
  readonly index: number;
  readonly line: number;
  readonly column: number;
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

export const readOxlintDiagnostics = (request: {
  readonly text: string;
  readonly purpose: DiagnosticPurpose;
}): Result<DiagnosticOutput, RunnerFailure> => {
  const { text, purpose } = request;
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return createToolFailure({
      detail: text.trim().slice(0, 2000) || "Oxlint returned no diagnostic output",
    });
  }
  const parsed = outputSchema.safeParse(document);
  if (!parsed.success) return createToolFailure({ detail: parsed.error.message });
  const fileless = parsed.data.diagnostics.find(({ filename }) => filename === undefined);
  if (fileless !== undefined) return createToolFailure({ detail: fileless.message });
  const diagnostics = parsed.data.diagnostics.filter((diagnostic): diagnostic is Diagnostic => {
    const { filename, code, labels, message } = diagnostic;
    return (
      filename !== undefined &&
      (filename !== "" ||
        code !== undefined ||
        labels.length !== 0 ||
        (message !== "There are new violations not covered by the suppressions file." &&
          (purpose === "lint" || message !== "There are suppressions that do not occur anymore.")))
    );
  });
  return { outcome: "ok", value: { ...parsed.data, diagnostics } };
};

export const runOxlintProcess = (
  request: OxlintInvocation & {
    readonly options: readonly string[];
    readonly rules: number;
    readonly purpose: "lint" | "directive-discovery";
  },
): Result<readonly Diagnostic[], RunnerFailure> => {
  const output = readOxlintDiagnostics({
    purpose: request.purpose,
    text: runOxlintCommand({
      ...request,
      arguments: [...createOxlintProcessPrefix(request), ...request.targets],
    }),
  });
  if (output.outcome === "failed") return output;
  const { number_of_files, number_of_rules, diagnostics } = output.value;
  return number_of_files === request.files.length && number_of_rules === request.rules
    ? { outcome: "ok", value: diagnostics }
    : createToolFailure({ detail: "Oxlint did not measure the requested files and rules" });
};

export const mapDiagnosticsToSites = (request: {
  readonly diagnostics: readonly Diagnostic[];
  readonly files: readonly string[];
  readonly sources: readonly { readonly fileName: string; readonly source: string }[];
  readonly rules: readonly string[];
}): Result<readonly OxlintSite[], RunnerFailure> => {
  const indices = new Map(request.files.map((file, index) => [file, index]));
  const sites: OxlintSite[] = [];
  const failed = request.diagnostics.reduce<Result<never, RunnerFailure> | undefined>(
    (previous, diagnostic) => {
      if (previous !== undefined) return previous;
      const index = indices.get(diagnostic.filename.replaceAll("\\", "/"));
      const rule = request.rules.find((name) => diagnostic.code === name.replace("/", "(") + ")");
      const span = diagnostic.labels[0]?.span;
      if (rule === undefined || index === undefined || span === undefined) {
        return createToolFailure({
          detail: `${index === undefined ? diagnostic.filename : request.sources[index].fileName}: ${diagnostic.message}`,
        });
      }
      const prefix = Buffer.from(request.sources[index].source).subarray(0, span.offset).toString();
      const linePrefix = prefix.split(/\r\n|[\n\r\u2028\u2029]/u).at(-1) ?? "";
      sites.push({ rule, index, line: span.line, column: linePrefix.length + 1 });
      return undefined;
    },
    undefined,
  );
  return failed ?? { outcome: "ok", value: sites };
};
