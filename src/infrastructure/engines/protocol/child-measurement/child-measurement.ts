import type { NamedEngineRun } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleExtension } from "../../../../application/ports/host/module-extension.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import { RECORDS_FOLDER } from "../../../../domain/records/hone-records/records-layout.ts";
import type { RunLoadFailure } from "../../../../domain/report/run-load-failure.ts";
import type { CheckedTree } from "../../../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import { createMeasurementEntrySegments } from "../../../node/modules/install-layout.ts";
import { createHostSessionLaunch } from "../../../node/process/execution-port.ts";
import { createExecutionSession } from "../../../node/process/execution-session.ts";
import {
  createMeasurementSessions,
  type MeasurementSessions,
  type ModuleTexts,
} from "./measurement-sessions.ts";
import {
  createMeasurementArguments,
  createMeasurementInput,
  decodeMeasuredRuns,
  type MeasurementArguments,
} from "./measurement-wire.ts";

type ChildEnginesLocations = MeasurementArguments & {
  readonly path: Pick<PathPort, "join">;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly moduleExtension: ModuleExtension;
};

type MeasuredTree = { readonly tree: CheckedTree };

type ChildEnginesStage = (
  stage: MeasuredTree,
) => Promise<Result<readonly NamedEngineRun[], RunLoadFailure>>;

type ChildEnginesRequest = ChildEnginesLocations & { readonly sessions: MeasurementSessions };

const LARGEST_MEASUREMENT_REPLY_LENGTH = 256 * 1024 * 1024;

const readTexts = (
  request: ChildEnginesLocations & { readonly files: readonly RepoPath[] },
): readonly (readonly [RepoPath, string])[] =>
  request.files.flatMap((file) => {
    const read = request.fileText.read({
      path: request.path.join({ segments: [request.repoRoot, file] }),
    });
    return read.outcome === "ok" ? [[file, read.value] as const] : [];
  });

export const readModuleTexts = (request: ChildEnginesLocations & MeasuredTree): ModuleTexts =>
  new Map(
    readTexts({
      ...request,
      files: [...request.tree.tracked, ...request.tree.unchecked].filter(
        (file) => !file.startsWith(`${RECORDS_FOLDER}/`),
      ),
    }),
  );

const measureInChild = async (
  request: ChildEnginesRequest & MeasuredTree,
): Promise<Result<readonly NamedEngineRun[], RunLoadFailure>> => {
  const asked = await request.sessions.ask({
    arguments: [
      request.path.join({ segments: createMeasurementEntrySegments(request) }),
      ...createMeasurementArguments(request),
    ],
    modules: readModuleTexts(request),
    text: createMeasurementInput(request),
  });
  return asked.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          context: "shared",
          failure: {
            kind: "unexpected-error",
            detail: `the measurement process did not finish: ${asked.error.detail}; error output: ${asked.error.stderr}`,
          },
        },
      }
    : decodeMeasuredRuns(asked.value);
};

export const createChildEnginesStage =
  (request: ChildEnginesRequest): ChildEnginesStage =>
  ({ tree }) =>
    measureInChild({ ...request, tree });

export const createDefaultMeasurementSessions = (): MeasurementSessions =>
  createMeasurementSessions({
    open: ({ arguments: sessionArguments }) =>
      createExecutionSession({
        launch: createHostSessionLaunch({ executable: process.execPath }),
        arguments: sessionArguments,
        maximumReplyLength: LARGEST_MEASUREMENT_REPLY_LENGTH,
      }),
  });
