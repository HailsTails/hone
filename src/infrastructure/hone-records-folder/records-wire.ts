import { z } from "zod";

import { isPackageName } from "../../domain/records/hone-records/package-name.ts";
import { recordedReachOf } from "../../domain/records/hone-records/recorded-reach.ts";
import { RECORDS_VERSION } from "../../domain/records/hone-records/records-layout.ts";
import type { WrittenRecord } from "../../domain/records/upgrade/records-mapping.ts";
import { catalogueNameSchema } from "../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import type { DeepReadonly, Equal } from "../engines/protocol/runner-module/type-equality.ts";
import { repoPathSchema } from "./repo-path.ts";
import { whyChainSchema } from "./why-chain.ts";

const DRIVE_LETTER = "[A-Za-z]:";

const SCHEME = String.raw`(?!file:|${DRIVE_LETTER})[a-z][a-z0-9+.-]*:`;

const SCHEME_MODULE = String.raw`${SCHEME}\S+`;

const textSchema = z.string().trim().min(1);

export const recordedReachSchema = z.string().transform((text, context) => {
  const reach = recordedReachOf({ text });
  if (reach === "not-a-recorded-reach") {
    context.addIssue({
      code: "custom",
      message:
        "is not a symptom's name, or a symptom's name and one of its checks written <symptom>#<check>",
    });
    return z.NEVER;
  }
  return reach;
});

const SCHEME_OR_MODULE = new RegExp(`^(?:${SCHEME_MODULE}|${SCHEME})$`);

export const packageNameSchema = z.string().refine(isPackageName, {
  error: "is not the name of one direct outside dependency",
});

export const outsidePartySchema = z
  .string()
  .refine((text) => isPackageName(text) || SCHEME_OR_MODULE.test(text), {
    error: "is not a package's name, a module such as node:fs, or a scheme such as node:",
  });

const carriedEntrySchema = z.record(z.string(), z.json());

export const recordsDocumentSchema = z.strictObject({
  version: z.literal(RECORDS_VERSION),
  records: z.array(z.json()),
});

export const carriedFormSchema = z.looseObject({ carried: z.json() });

const mapIssueToRetiredField = (issue: z.core.$ZodRawIssue): string | undefined =>
  issue.code === "unrecognized_keys" && issue.keys.includes("symptom")
    ? "`symptom` is `answers` in version 2"
    : undefined;

export const debtWireSchema = z.strictObject(
  {
    answers: recordedReachSchema,
    file: repoPathSchema,
    note: textSchema.exactOptional(),
    findings: z.int().nonnegative().optional(),
    held: z.int().positive().optional(),
    carried: carriedEntrySchema.exactOptional(),
  },
  { error: mapIssueToRetiredField },
);

export const statedAuthorisedLocationWireSchema = z.strictObject(
  {
    answers: recordedReachSchema,
    file: repoPathSchema,
    outsideParty: outsidePartySchema.exactOptional(),
    targetType: textSchema.optional(),
    flaggedNames: z.tuple([textSchema], textSchema).readonly().optional(),
    pattern: textSchema.optional(),
    referencedFrom: repoPathSchema.optional(),
    case: textSchema,
    owes: textSchema,
    whyChain: whyChainSchema,
  },
  { error: mapIssueToRetiredField },
);

export const carriedAuthorisedLocationWireSchema = z.strictObject(
  {
    answers: recordedReachSchema,
    file: repoPathSchema,
    outsideParty: outsidePartySchema.exactOptional(),
    carried: carriedEntrySchema,
  },
  { error: mapIssueToRetiredField },
);

type Assert<Condition extends true> = Condition;

export type WrittenRecordMatchesWire = Assert<
  Equal<
    DeepReadonly<
      | Omit<z.input<typeof debtWireSchema>, "findings" | "held">
      | z.input<typeof carriedAuthorisedLocationWireSchema>
    >,
    WrittenRecord
  >
>;

export const deviationWireSchema = z.strictObject({
  recipe: catalogueNameSchema,
  file: repoPathSchema,
  recipeReason: textSchema,
  reasonFails: textSchema,
  evidence: textSchema,
  ruleHolds: textSchema,
});

export const dependencyRecordWireSchema = z.strictObject({
  dependency: packageNameSchema,
  nativeWay: textSchema,
  whyNotEnough: textSchema,
  peerRisk: textSchema.optional(),
});
