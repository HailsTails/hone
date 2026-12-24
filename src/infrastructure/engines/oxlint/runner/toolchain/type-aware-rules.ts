import { z } from "zod";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { runOxlintCommand } from "./oxlint-command.ts";
import { readOxlintJson } from "./oxlint-diagnostics.ts";

const listedRulesSchema = z.array(
  z.object({ scope: z.string(), value: z.string(), ["type_aware"]: z.boolean() }),
);

export type ReadTypeAwareRules = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
}) => Result<ReadonlySet<string>, RunnerFailure>;

export const readTypeAwareRules: ReadTypeAwareRules = (request) => {
  const ran = runOxlintCommand({ ...request, arguments: ["--rules", "--format=json"] });
  if (ran.outcome === "failed") return ran;
  const listed = readOxlintJson({ text: ran.value, absent: "Oxlint listed no rules" });
  if (listed.outcome === "failed") return listed;
  const rules = listedRulesSchema.safeParse(listed.value);
  return rules.success
    ? {
        outcome: "ok",
        value: new Set(
          rules.data
            .filter((rule) => rule["type_aware"])
            .map(({ scope, value: name }) => `${scope}/${name}`),
        ),
      }
    : createToolFailure({ detail: z.prettifyError(rules.error) });
};
