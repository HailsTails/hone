import type { z } from "zod";

import { CATALOGUE_NAME } from "../../domain/language-layer/catalogue-name.ts";
import {
  createRefusedKeys,
  FIELD_TYPES,
  type FieldRefusal,
  type FieldRefused,
} from "../../domain/report/field-refused.ts";
import type { Result } from "../../domain/result.ts";

type SchemaIssue = z.core.$ZodIssue;

type RefusedValue = Exclude<SchemaIssue, z.core.$ZodIssueUnrecognizedKeys>;

export const CHECK_ADDRESS_FORMAT = "check-address";

const CATALOGUE_NAME_PATTERN = String(new RegExp(`^${CATALOGUE_NAME}$`));

const mapWrongTypeToRefusal = (request: {
  readonly issue: z.core.$ZodIssueInvalidType;
}): FieldRefusal => {
  const { expected } = request.issue;
  const type = expected === "record" ? "object" : FIELD_TYPES.find((known) => known === expected);
  return type === undefined ? { kind: "fits-no-form" } : { kind: "wrong-type", type };
};

const mapTooSmallToRefusal = (request: {
  readonly issue: z.core.$ZodIssueTooSmall;
}): FieldRefusal => {
  const { origin } = request.issue;
  const minimum = Number(request.issue.minimum);
  if (origin === "string") {
    return { kind: "text-too-short", minimum };
  }
  return origin === "array" ? { kind: "list-too-short", minimum } : { kind: "fits-no-form" };
};

const mapMisformedTextToRefusal = (request: {
  readonly issue: z.core.$ZodIssueInvalidStringFormat;
}): FieldRefusal => {
  const { format, pattern } = request.issue;
  if (format === CHECK_ADDRESS_FORMAT) {
    return { kind: "not-a-check-address" };
  }
  return pattern === CATALOGUE_NAME_PATTERN
    ? { kind: "not-a-catalogue-name" }
    : { kind: "fits-no-form" };
};

const mapRefusedValueToRefusal = (request: { readonly issue: RefusedValue }): FieldRefusal => {
  const { issue } = request;
  if (issue.input === undefined) {
    return { kind: "missing" };
  }
  switch (issue.code) {
    case "invalid_type":
      return mapWrongTypeToRefusal({ issue });
    case "too_small":
      return mapTooSmallToRefusal({ issue });
    case "invalid_format":
      return mapMisformedTextToRefusal({ issue });
    case "invalid_value":
      return {
        kind: "value-not-allowed",
        allowed: issue.values.filter(
          (allowed) => typeof allowed === "string" || typeof allowed === "number",
        ),
      };
    case "invalid_key":
      return { kind: "key-not-allowed" };
    case "too_big":
    case "invalid_union":
    case "invalid_element":
    case "not_multiple_of":
    case "custom":
      return { kind: "fits-no-form" };
  }
};

const mapIssueToRefusedFields = (request: {
  readonly issue: SchemaIssue;
}): readonly FieldRefused[] => {
  const { issue } = request;
  const path = issue.path.map((key) => (typeof key === "symbol" ? String(key) : key));
  return issue.code === "unrecognized_keys"
    ? createRefusedKeys({ path, keys: issue.keys })
    : [{ kind: "field-refused", path, refusal: mapRefusedValueToRefusal({ issue }) }];
};

export const readDocumentFields = <Schema extends z.ZodType>(request: {
  readonly schema: Schema;
  readonly document: unknown;
}): Result<z.output<Schema>, readonly FieldRefused[]> => {
  const parsed = request.schema.safeParse(request.document, { reportInput: true });
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : {
        outcome: "failed",
        error: parsed.error.issues.flatMap((issue) => mapIssueToRefusedFields({ issue })),
      };
};
