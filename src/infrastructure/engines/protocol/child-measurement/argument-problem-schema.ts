import { z } from "zod";

import type { ArgumentProblem } from "../../../../domain/report/argument-problem.ts";
import {
  SUBCOMMANDS,
  SWITCH_OPTION_NAMES,
  VALUE_OPTION_NAMES,
} from "../../../command-line/arguments/command-line.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

const subcommandSchema = z.enum(SUBCOMMANDS);

const valueOptionSchema = z.strictObject({
  takes: z.literal("value"),
  name: z.enum(VALUE_OPTION_NAMES),
  value: z.string(),
  need: z.enum(["required", "optional"]),
  occurrence: z.enum(["once", "repeated"]),
  summary: z.string(),
});

const commandOptionSchema = z.discriminatedUnion("takes", [
  valueOptionSchema,
  z.strictObject({
    takes: z.literal("nothing"),
    name: z.enum(SWITCH_OPTION_NAMES),
    summary: z.string(),
  }),
]);

export const argumentProblemSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("command-missing") }),
  z.strictObject({ kind: z.literal("command-unknown"), given: z.string() }),
  z.strictObject({ kind: z.literal("flag-extra"), flag: z.string(), given: z.string() }),
  z.strictObject({
    kind: z.literal("argument-unexpected"),
    subcommand: subcommandSchema,
    given: z.string(),
  }),
  z.strictObject({
    kind: z.literal("option-unknown"),
    subcommand: subcommandSchema,
    given: z.string(),
  }),
  z.strictObject({
    kind: z.literal("option-joined"),
    option: valueOptionSchema,
    given: z.string(),
  }),
  z.strictObject({ kind: z.literal("value-missing"), option: valueOptionSchema }),
  z.strictObject({ kind: z.literal("option-repeated"), option: commandOptionSchema }),
  z.strictObject({
    kind: z.literal("option-required"),
    subcommand: subcommandSchema,
    option: valueOptionSchema,
  }),
  z.strictObject({
    kind: z.literal("choice-invalid"),
    option: valueOptionSchema,
    choices: z.array(z.string()).readonly(),
    given: z.string(),
  }),
  z.strictObject({ kind: z.literal("repo-unresolvable"), given: z.string() }),
  z.strictObject({
    kind: z.literal("path-invalid"),
    option: valueOptionSchema,
    given: z.string(),
  }),
  z.strictObject({ kind: z.literal("target-with-base-revision") }),
  z.strictObject({ kind: z.literal("pre-push-with-base-revision") }),
  z.strictObject({ kind: z.literal("pre-push-outside-hook") }),
  z.strictObject({ kind: z.literal("whys-unpaired") }),
  z.strictObject({ kind: z.literal("file-invalid"), given: z.string() }),
  z.strictObject({ kind: z.literal("answers-unowned"), given: z.string() }),
]);

export const isArgumentProblemSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof argumentProblemSchema>>,
  ArgumentProblem
> = true;
