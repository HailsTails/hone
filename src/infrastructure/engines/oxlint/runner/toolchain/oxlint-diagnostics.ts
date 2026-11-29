import { z } from "zod";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createDefaultExecutionPort } from "../../../../node/process/execution-port.ts";

const executable = process.execPath;
const execution = createDefaultExecutionPort({
  policy: {
    executable,
    environment: ({ ambient }) => ambient,
    timeoutMilliseconds: undefined,
    maximumOutputBytes: 64 * 1024 * 1024,
    stdout: "captured",
    replyPipe: "none",
  },
});

const spanSchema = z.object({
  offset: z.number().int().nonnegative(),
  length: z.number().int().nonnegative(),
  line: z.number().int().positive(),
});

const outputSchema = z.object({
  diagnostics: z.array(
    z.object({
      filename: z.string(),
      message: z.string(),
      code: z.string().optional(),
      labels: z.array(z.object({ span: spanSchema })),
    }),
  ),
  ["number_of_files"]: z.number(),
  ["number_of_rules"]: z.number(),
});

export type Diagnostic = z.output<typeof outputSchema>["diagnostics"][number];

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

export const createOxlintProcessPrefix = (request: {
  readonly config: string;
  readonly options: readonly string[];
}): readonly string[] => [
  "--format=json",
  "--config",
  request.config,
  "--no-ignore",
  "--disable-nested-config",
  "--threads=1",
  ...request.options,
  "--",
];

export const windowsOxlintArgumentUnits = (argument: string): number => {
  if (argument.length === 0) return 2;
  if (!/[ \t"]/u.test(argument)) return argument.length;
  const escapes = [...argument.matchAll(/\\*(?:"|$)/gu)].reduce(
    (units, [escaped]) => units + escaped.length,
    0,
  );
  return argument.length + escapes + 2;
};

export const windowsOxlintPrefixUnits = (cli: string, prefix: readonly string[]): number =>
  [executable, cli, ...prefix].reduce(
    (units, argument) => units + windowsOxlintArgumentUnits(argument) + 1,
    0,
  );

export const runOxlintCommand = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly arguments: readonly string[];
}): string => {
  const executed = execution.run({
    arguments: [request.cli, ...request.arguments],
    cwd: request.folder,
  });
  if (executed.outcome === "failed") throw new Error(executed.error.detail);
  const { status, stdout, stderr } = executed.value;
  if (status !== 0 && (status !== 1 || stdout.trim() === "")) {
    throw new Error(stderr.trim() || stdout.trim() || `Oxlint exited with status ${status}`);
  }
  return stdout;
};

type DiagnosticPurpose = "lint" | "raw-measurement" | "directive-discovery";

export const readOxlintDiagnostics = (request: {
  readonly text: string;
  readonly purpose: DiagnosticPurpose;
}): z.output<typeof outputSchema> => {
  const { text, purpose } = request;
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    throw new Error(text.trim().slice(0, 2000) || "Oxlint returned no diagnostic output", {
      cause: error,
    });
  }
  const output = outputSchema.parse(document);
  return {
    ...output,
    diagnostics: output.diagnostics.filter(
      ({ filename, code, labels, message }) =>
        filename !== "" ||
        code !== undefined ||
        labels.length !== 0 ||
        (message !== "There are new violations not covered by the suppressions file." &&
          (purpose === "lint" || message !== "There are suppressions that do not occur anymore.")),
    ),
  };
};

export const runOxlintProcess = (
  request: OxlintInvocation & {
    readonly options: readonly string[];
    readonly rules: number;
    readonly purpose: "lint" | "directive-discovery";
  },
): readonly Diagnostic[] => {
  const output = readOxlintDiagnostics({
    purpose: request.purpose,
    text: runOxlintCommand({
      ...request,
      arguments: [...createOxlintProcessPrefix(request), ...request.targets],
    }),
  });
  if (output.number_of_files !== request.files.length || output.number_of_rules !== request.rules) {
    throw new Error("Oxlint did not measure the requested files and rules");
  }
  return output.diagnostics;
};

export const mapDiagnosticsToSites = (request: {
  readonly diagnostics: readonly Diagnostic[];
  readonly files: readonly string[];
  readonly sources: readonly { readonly fileName: string; readonly source: string }[];
  readonly rules: readonly string[];
}): readonly OxlintSite[] => {
  const indices = new Map(request.files.map((file, index) => [file, index]));
  return request.diagnostics.map((diagnostic) => {
    const index = indices.get(diagnostic.filename.replaceAll("\\", "/"));
    const rule = request.rules.find((name) => diagnostic.code === name.replace("/", "(") + ")");
    const span = diagnostic.labels[0]?.span;
    if (rule === undefined || index === undefined || span === undefined) {
      throw new Error(
        `${index === undefined ? diagnostic.filename : request.sources[index].fileName}: ${diagnostic.message}`,
      );
    }
    const prefix = Buffer.from(request.sources[index].source).subarray(0, span.offset).toString();
    const linePrefix = prefix.split(/\r\n|[\n\r\u2028\u2029]/u).at(-1) ?? "";
    return { rule, index, line: span.line, column: linePrefix.length + 1 };
  });
};
