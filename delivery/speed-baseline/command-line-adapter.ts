import { z } from "zod";

import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { Result } from "../../src/domain/result.ts";
import { argumentProblemText } from "../../src/infrastructure/command-line/arguments/argument-problem.ts";
import {
  BASE_REVISION_OPTION,
  REPO_OPTION,
} from "../../src/infrastructure/command-line/arguments/command-line.ts";
import { repoPathSchema } from "../../src/infrastructure/hone-records-folder/repo-path.ts";
import type {
  SpeedBaselineArguments,
  SpeedBaselineArgumentsPort,
  SpeedBaselineUsageRefusal,
} from "./speed-baseline-arguments-port.ts";
import type { SpeedMeasure } from "./speed-samples.ts";

type SpeedOption = { readonly name: string; readonly value: string };

const CALIBRATE_FLAG = "--calibrate";

const BASELINE_REVISION_OPTION: SpeedOption = { name: "--baseline-revision", value: "<revision>" };

const SAMPLE_SETTINGS_OPTION: SpeedOption = { name: "--sample-settings", value: "<path>" };

const ALLOWANCE_OPTIONS: Readonly<Record<SpeedMeasure, SpeedOption>> = {
  coldCpu: { name: "--cold-cpu-allowance", value: "<percent>" },
  coldWall: { name: "--cold-wall-allowance", value: "<percent>" },
  warmCpu: { name: "--warm-cpu-allowance", value: "<percent>" },
  warmWall: { name: "--warm-wall-allowance", value: "<percent>" },
};

const JOINABLE_OPTIONS = [REPO_OPTION, BASE_REVISION_OPTION];

const SAMPLE_OPTIONS: readonly SpeedOption[] = [
  ...JOINABLE_OPTIONS,
  BASELINE_REVISION_OPTION,
  SAMPLE_SETTINGS_OPTION,
];

const VALUE_OPTIONS: readonly SpeedOption[] = [
  ...SAMPLE_OPTIONS,
  ...Object.values(ALLOWANCE_OPTIONS),
];

const mapOptionToUsage = (option: SpeedOption): string => `${option.name} ${option.value}`;

const SPEED_BASELINE_USAGE = `usage: corepack pnpm run speed-baseline ${SAMPLE_OPTIONS.map(mapOptionToUsage).join(" ")} (${CALIBRATE_FLAG} | ${Object.values(ALLOWANCE_OPTIONS).map(mapOptionToUsage).join(" ")})\n`;

const optionValueSchema = z
  .string()
  .min(1)
  .refine((word) => !word.startsWith("--"));

const onceSchema = z.tuple([optionValueSchema]).transform(([given]) => given);

const percentSchema = z
  .tuple([optionValueSchema.transform(Number).pipe(z.number().positive())])
  .transform(([percent]) => percent);

const sharedOptionsSchema = z.object({
  repo: onceSchema,
  targetBaseRevision: onceSchema,
  baselineRevision: onceSchema,
  sampleSettings: z.tuple([repoPathSchema]).transform(([given]) => given),
  unexpected: z.array(z.string()).max(0),
});

const speedBaselineOptionsSchema = z.discriminatedUnion("calibrate", [
  sharedOptionsSchema.extend({
    calibrate: z.literal(false),
    allowances: z.object({
      coldCpu: percentSchema,
      coldWall: percentSchema,
      warmCpu: percentSchema,
      warmWall: percentSchema,
    }),
  }),
  sharedOptionsSchema.extend({
    calibrate: z.literal(true),
    allowances: z.object({
      coldCpu: z.tuple([]),
      coldWall: z.tuple([]),
      warmCpu: z.tuple([]),
      warmWall: z.tuple([]),
    }),
  }),
]);

const createUsageRefusal = (request: { readonly detail: string }): SpeedBaselineUsageRefusal => ({
  kind: "usage-refused",
  detail: request.detail,
  usage: SPEED_BASELINE_USAGE,
});

const mapArgumentsToJoinedOptionRefusal = (request: {
  readonly arguments: readonly string[];
}): SpeedBaselineUsageRefusal | undefined => {
  const [joined] = JOINABLE_OPTIONS.flatMap((option) => {
    const given = request.arguments.find((argument) => argument.startsWith(`${option.name}=`));
    return given === undefined ? [] : [{ option, given }];
  });
  return joined === undefined
    ? undefined
    : createUsageRefusal({
        detail: argumentProblemText({ problem: { kind: "option-joined", ...joined } }),
      });
};

const mapArgumentsToOptionValues = (request: {
  readonly arguments: readonly string[];
  readonly option: SpeedOption;
}): readonly (string | undefined)[] =>
  request.arguments.flatMap((argument, position) =>
    argument === request.option.name ? [request.arguments[position + 1]] : [],
  );

const mapArgumentsToGivenOptions = (request: {
  readonly arguments: readonly string[];
}): unknown => {
  const readOptionValues = (option: SpeedOption): readonly (string | undefined)[] =>
    mapArgumentsToOptionValues({ arguments: request.arguments, option });
  return {
    repo: readOptionValues(REPO_OPTION),
    targetBaseRevision: readOptionValues(BASE_REVISION_OPTION),
    baselineRevision: readOptionValues(BASELINE_REVISION_OPTION),
    sampleSettings: readOptionValues(SAMPLE_SETTINGS_OPTION),
    calibrate: request.arguments.includes(CALIBRATE_FLAG),
    allowances: {
      coldCpu: readOptionValues(ALLOWANCE_OPTIONS.coldCpu),
      coldWall: readOptionValues(ALLOWANCE_OPTIONS.coldWall),
      warmCpu: readOptionValues(ALLOWANCE_OPTIONS.warmCpu),
      warmWall: readOptionValues(ALLOWANCE_OPTIONS.warmWall),
    },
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
    const parsed = speedBaselineOptionsSchema.safeParse(mapArgumentsToGivenOptions(options));
    if (!parsed.success) {
      return {
        outcome: "failed",
        error: createUsageRefusal({ detail: z.prettifyError(parsed.error) }),
      };
    }
    const repo = options.path.resolve({ path: parsed.data.repo });
    if (repo.outcome === "failed") {
      return {
        outcome: "failed",
        error: createUsageRefusal({ detail: `${parsed.data.repo} cannot be resolved` }),
      };
    }
    const given = parsed.data;
    return {
      outcome: "ok",
      value: {
        repo: repo.value,
        targetBaseRevision: given.targetBaseRevision,
        baselineRevision: given.baselineRevision,
        sampleSettings: given.sampleSettings,
        measurement: given.calibrate
          ? { mode: "calibrate" }
          : { mode: "compare", allowancePercents: given.allowances },
      },
    };
  },
});
