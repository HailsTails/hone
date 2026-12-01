import { z } from "zod";

import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { Result } from "../../src/domain/result.ts";
import { argumentProblemText } from "../../src/infrastructure/command-line/arguments/argument-problem.ts";
import {
  BASE_REVISION_OPTION,
  REPO_OPTION,
} from "../../src/infrastructure/command-line/arguments/command-line.ts";
import { repoArgumentOf } from "../../src/infrastructure/command-line/arguments/repo-argument.ts";
import type {
  SpeedBaselineArguments,
  SpeedBaselineArgumentsPort,
  SpeedBaselineUsageRefusal,
} from "./speed-baseline-arguments-port.ts";

const CALIBRATE_FLAG = "--calibrate";

const VALUE_OPTIONS = [REPO_OPTION, BASE_REVISION_OPTION];

const SPEED_BASELINE_USAGE = `usage: corepack pnpm run speed-baseline ${VALUE_OPTIONS.map((option) => `${option.name} ${option.value}`).join(" ")} [${CALIBRATE_FLAG}]\n`;

const optionValueSchema = z
  .string()
  .min(1)
  .refine((word) => !word.startsWith("--"));

const speedBaselineOptionsSchema = z.object({
  repo: optionValueSchema,
  targetBaseRevision: optionValueSchema,
  calibrate: z.boolean(),
  unexpected: z.array(z.string()).max(0),
});

const createUsageRefusal = (request: { readonly detail: string }): SpeedBaselineUsageRefusal => ({
  kind: "usage-refused",
  detail: request.detail,
  usage: SPEED_BASELINE_USAGE,
});

const mapArgumentsToJoinedOptionRefusal = (request: {
  readonly arguments: readonly string[];
}): SpeedBaselineUsageRefusal | undefined => {
  const [joined] = VALUE_OPTIONS.flatMap((option) => {
    const given = request.arguments.find((argument) => argument.startsWith(`${option.name}=`));
    return given === undefined ? [] : [{ option, given }];
  });
  return joined === undefined
    ? undefined
    : createUsageRefusal({
        detail: argumentProblemText({ problem: { kind: "option-joined", ...joined } }),
      });
};

const mapArgumentsToGivenOptions = (request: {
  readonly arguments: readonly string[];
  readonly revisionPosition: number;
}): unknown => {
  const { revisionPosition } = request;
  return {
    repo: repoArgumentOf(request),
    targetBaseRevision:
      revisionPosition === -1 ? undefined : request.arguments[revisionPosition + 1],
    calibrate: request.arguments.includes(CALIBRATE_FLAG),
    unexpected: request.arguments.filter(
      (argument, position) =>
        argument !== CALIBRATE_FLAG &&
        VALUE_OPTIONS.every(
          (option) => option.name !== argument && option.name !== request.arguments[position - 1],
        ),
    ),
  };
};

export const createCommandLineArgumentsPort = (options: {
  readonly arguments: readonly string[];
  readonly path: PathPort;
}): SpeedBaselineArgumentsPort => ({
  read: (): Result<SpeedBaselineArguments, SpeedBaselineUsageRefusal> => {
    const joined = mapArgumentsToJoinedOptionRefusal(options);
    if (joined !== undefined) return { outcome: "failed", error: joined };
    const revisionPosition = options.arguments.indexOf(BASE_REVISION_OPTION.name);
    if (revisionPosition !== options.arguments.lastIndexOf(BASE_REVISION_OPTION.name)) {
      return {
        outcome: "failed",
        error: createUsageRefusal({
          detail: argumentProblemText({
            problem: { kind: "option-repeated", option: BASE_REVISION_OPTION },
          }),
        }),
      };
    }
    const parsed = speedBaselineOptionsSchema.safeParse(
      mapArgumentsToGivenOptions({ ...options, revisionPosition }),
    );
    if (!parsed.success) {
      return {
        outcome: "failed",
        error: createUsageRefusal({ detail: z.prettifyError(parsed.error) }),
      };
    }
    const repo = options.path.resolve({ path: parsed.data.repo });
    return repo.outcome === "failed"
      ? {
          outcome: "failed",
          error: createUsageRefusal({ detail: `${parsed.data.repo} cannot be resolved` }),
        }
      : {
          outcome: "ok",
          value: {
            repo: repo.value,
            mode: parsed.data.calibrate ? "calibrate" : "compare",
            targetBaseRevision: parsed.data.targetBaseRevision,
          },
        };
  },
});
