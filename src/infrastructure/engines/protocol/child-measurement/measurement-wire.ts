import { z } from "zod";

import type { NamedEngineRun } from "../../../../application/ports/engine/engine-run.ts";
import type { ProcessPort } from "../../../../application/ports/host/process-port.ts";
import type { ReplyPort } from "../../../../application/ports/host/reply-port.ts";
import type { RequestPort } from "../../../../application/ports/host/request-port.ts";
import type {
  MeasurementReplyFault,
  MeasurementRequestFault,
} from "../../../../domain/report/measurement-fault.ts";
import type { RunLoadFailure } from "../../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import type { CheckedTree } from "../../../../domain/repository/checked-tree.ts";
import type { Result } from "../../../../domain/result.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import { mapTextToJson } from "../../../content-files/parsed-json.ts";
import { engineIdSchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import {
  decodeUnscopedChecksReport,
  boundChecksRunReportSchema,
} from "../checks/checks-runner-module-schema.ts";
import { nativeExceptionKindSchema } from "../runner-module/runner-result-schema.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";
import { runLoadFailureSchema } from "./run-load-failure-schema.ts";

export type MeasurementArguments = {
  readonly installRoot: AbsolutePath;
  readonly repoRoot: AbsolutePath;
};

export type Measuring = MeasurementArguments & { readonly tree: CheckedTree };

type MeasuredRuns = Result<readonly NamedEngineRun[], RunLoadFailure>;

export type MeasureEngines = (measuring: Measuring) => Promise<MeasuredRuns>;

const measurementArgumentsSchema = z
  .tuple([absolutePathSchema, absolutePathSchema])
  .transform(([installRoot, repoRoot]) => ({ installRoot, repoRoot }));

export const isMeasurementArgumentsSchemaEqual: Equal<
  DeepReadonly<z.output<typeof measurementArgumentsSchema>>,
  MeasurementArguments
> = true;

const checkedTreeSchema = z.strictObject({
  tracked: z.array(repoPathSchema).readonly(),
  unchecked: z.array(repoPathSchema).readonly(),
  declaredConfigRoots: z.array(repoPathSchema).readonly(),
});

export const isCheckedTreeSchemaEqual: Equal<
  DeepReadonly<z.output<typeof checkedTreeSchema>>,
  CheckedTree
> = true;

const engineReplySchema = z.strictObject({
  mechanism: engineIdSchema,
  coverableKinds: z.array(nativeExceptionKindSchema).readonly(),
  report: boundChecksRunReportSchema,
  comparedOutputs: z.array(repoPathSchema).readonly(),
});

const measurementReplySchema = z.discriminatedUnion("outcome", [
  z.strictObject({ outcome: z.literal("measured"), runs: z.array(engineReplySchema).readonly() }),
  z.strictObject({ outcome: z.literal("not-loaded"), failure: runLoadFailureSchema }),
]);

type MeasurementReply = z.output<typeof measurementReplySchema>;

export const createMeasurementArguments = (request: MeasurementArguments): readonly string[] => [
  request.installRoot,
  request.repoRoot,
];

export const createMeasurementInput = (request: { readonly tree: CheckedTree }): string =>
  JSON.stringify(request.tree);

const mapRunToEngineReply = (request: {
  readonly run: NamedEngineRun;
}): z.input<typeof engineReplySchema> => {
  const {
    mechanism,
    coverableKinds,
    comparedOutputs,
    coverage: _coverage,
    ...report
  } = request.run;
  return {
    mechanism,
    coverableKinds,
    report:
      report.projection === "current-with-file" ? { ...report, projection: "current" } : report,
    comparedOutputs,
  };
};

const mapMeasuredToReply = (request: {
  readonly measured: MeasuredRuns;
}): z.input<typeof measurementReplySchema> =>
  request.measured.outcome === "failed"
    ? { outcome: "not-loaded", failure: request.measured.error }
    : {
        outcome: "measured",
        runs: request.measured.value.map((run) => mapRunToEngineReply({ run })),
      };

const decodeTree = (request: {
  readonly input: string;
}): Result<CheckedTree, MeasurementRequestFault> => {
  const document = mapTextToJson({ text: request.input });
  if (document.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "measurement-tree-unparseable", detail: document.error },
    };
  }
  const tree = readDocumentFields({ schema: checkedTreeSchema, document: document.value });
  return tree.outcome === "ok"
    ? tree
    : { outcome: "failed", error: { kind: "measurement-tree-refused", fields: tree.error } };
};

const decodeMeasuring = (request: {
  readonly arguments: readonly string[];
  readonly input: string;
}): Result<Measuring, MeasurementRequestFault> => {
  const located = readDocumentFields({
    schema: measurementArgumentsSchema,
    document: request.arguments,
  });
  if (located.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "measurement-arguments-refused", fields: located.error },
    };
  }
  const tree = decodeTree(request);
  return tree.outcome === "ok"
    ? { outcome: "ok", value: { ...located.value, tree: tree.value } }
    : tree;
};

const readMeasured = async (request: {
  readonly process: Pick<ProcessPort, "arguments">;
  readonly request: RequestPort;
  readonly measure: MeasureEngines;
}): Promise<MeasuredRuns> => {
  const measuring = decodeMeasuring({
    arguments: request.process.arguments,
    input: request.request.read(),
  });
  return measuring.outcome === "ok"
    ? request.measure(measuring.value)
    : {
        outcome: "failed",
        error: { context: "measurement", failure: measuring.error },
      };
};

export const runEnginesMeasurement = async (request: {
  readonly process: Pick<ProcessPort, "arguments">;
  readonly request: RequestPort;
  readonly reply: ReplyPort;
  readonly measure: MeasureEngines;
}): Promise<void> => {
  const measured = await readMeasured(request);
  request.reply.write({ text: JSON.stringify(mapMeasuredToReply({ measured })) });
};

type EndedMeasurement = {
  readonly status: number;
  readonly reply: string;
  readonly stderr: string;
};

const decodeReply = (
  request: EndedMeasurement,
): Result<MeasurementReply, MeasurementReplyFault> => {
  const { status, stderr } = request;
  const document = mapTextToJson({ text: request.reply });
  if (document.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "measurement-reply-unparseable", status, stderr, detail: document.error },
    };
  }
  const reply = readDocumentFields({ schema: measurementReplySchema, document: document.value });
  return reply.outcome === "ok"
    ? reply
    : {
        outcome: "failed",
        error: { kind: "measurement-reply-refused", status, stderr, fields: reply.error },
      };
};

const mapReplyToRuns = (reply: MeasurementReply): MeasuredRuns =>
  reply.outcome === "not-loaded"
    ? { outcome: "failed", error: reply.failure }
    : {
        outcome: "ok",
        value: reply.runs.map(({ mechanism, coverableKinds, report, comparedOutputs }) => ({
          ...decodeUnscopedChecksReport(report),
          mechanism,
          coverableKinds,
          coverage: { kind: "scope-unavailable" },
          comparedOutputs,
        })),
      };

export const decodeMeasuredRuns = (request: EndedMeasurement): MeasuredRuns => {
  const reply = decodeReply(request);
  return reply.outcome === "ok"
    ? mapReplyToRuns(reply.value)
    : { outcome: "failed", error: { context: "measurement", failure: reply.error } };
};
