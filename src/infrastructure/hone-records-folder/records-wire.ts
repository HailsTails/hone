import { z } from "zod";

import { isPackageName } from "../../domain/records/hone-records/package-name.ts";
import { mapTextToRecordedReach } from "../../domain/records/hone-records/recorded-reach.ts";
import { RECORDS_VERSION } from "../../domain/records/hone-records/records-layout.ts";
import type { WrittenRecord } from "../../domain/records/upgrade/records-mapping.ts";
import type { TextForm } from "../../domain/report/field-refused.ts";
import { catalogueNameSchema } from "../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createReadTextSchema } from "../content-files/text-form-schema.ts";
import type { DeepReadonly, Equal } from "../engines/protocol/runner-module/type-equality.ts";
import { repoPathSchema } from "./repo-path.ts";
import { whyChainDraftSchema } from "./why-chain.ts";

const DRIVE_LETTER = "[A-Za-z]:";

const SCHEME = String.raw`(?!file:|${DRIVE_LETTER})[a-z][a-z0-9+.-]*:`;

const SCHEME_MODULE = String.raw`${SCHEME}\S+`;

const textSchema = z.string().trim().min(1);

export const recordedReachSchema = createReadTextSchema({
  form: "recorded-reach",
  readText: (text) => mapTextToRecordedReach({ text }),
});

const SCHEME_OR_MODULE = new RegExp(`^(?:${SCHEME_MODULE}|${SCHEME})$`);

export const packageNameSchema = z.stringFormat<TextForm>("package-name", isPackageName);

export const outsidePartySchema = z.stringFormat<TextForm>(
  "outside-party",
  (text) => isPackageName(text) || SCHEME_OR_MODULE.test(text),
);

const carriedEntrySchema = z.record(z.string(), z.json());

export const recordsDocumentSchema = z.strictObject({
  version: z.literal(RECORDS_VERSION),
  records: z.array(z.json()),
});

export const carriedFormSchema = z.looseObject({ carried: z.json() });

export const debtWireSchema = z.strictObject({
  answers: recordedReachSchema,
  file: repoPathSchema,
  note: textSchema.exactOptional(),
  findings: z.int().nonnegative().optional(),
  held: z.int().min(1).optional(),
  carried: carriedEntrySchema.exactOptional(),
});

export const whyChainHolderSchema = z.object({ whyChain: whyChainDraftSchema });

export const statedAuthorisedLocationWireSchema = z.strictObject({
  answers: recordedReachSchema,
  file: repoPathSchema,
  outsideParty: outsidePartySchema.exactOptional(),
  targetType: textSchema.optional(),
  flaggedNames: z.tuple([textSchema], textSchema).readonly().optional(),
  pattern: textSchema.optional(),
  referencedFrom: repoPathSchema.optional(),
  case: textSchema,
  owes: textSchema,
  whyChain: whyChainDraftSchema.strict(),
});

const locationFields = statedAuthorisedLocationWireSchema.shape;

export const statedIdentitySchema = z.object({
  answers: locationFields.answers.optional().catch(undefined),
  file: locationFields.file.optional().catch(undefined),
  outsideParty: outsidePartySchema.optional().catch(undefined),
  targetType: locationFields.targetType.catch(undefined),
  flaggedNames: locationFields.flaggedNames.catch(undefined),
  pattern: locationFields.pattern.catch(undefined),
});

export const carriedAuthorisedLocationWireSchema = z.strictObject({
  answers: recordedReachSchema,
  file: repoPathSchema,
  outsideParty: outsidePartySchema.exactOptional(),
  carried: carriedEntrySchema,
});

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
