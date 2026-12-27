import type { z } from "zod";

import {
  createRefusedKeys,
  type FieldRefusal,
  type FieldRefused,
  type FieldType,
  type TextForm,
  TEXT_FORMS,
} from "../../domain/json-values/field-refused.ts";
import type { Result } from "../../domain/result.ts";

type SchemaIssue = z.core.$ZodIssue;

type Forms<Form> = { readonly forms: readonly Form[] };

type RefusedValue = Exclude<SchemaIssue, z.core.$ZodIssueUnrecognizedKeys>;

const EXPECTED_TYPES: ReadonlyMap<string, FieldType> = new Map([
  ["string", "string"],
  ["array", "array"],
  ["tuple", "array"],
  ["object", "object"],
  ["record", "object"],
  ["number", "number"],
  ["int", "integer"],
  ["function", "function"],
]);

const mapWrongTypeToRefusal = (request: {
  readonly issue: z.core.$ZodIssueInvalidType;
}): FieldRefusal<never> => {
  const type = EXPECTED_TYPES.get(request.issue.expected);
  return type === undefined ? { kind: "fits-no-form" } : { kind: "wrong-type", type };
};

const mapTooSmallToRefusal = (request: {
  readonly issue: z.core.$ZodIssueTooSmall;
}): FieldRefusal<never> => {
  const { origin } = request.issue;
  const minimum = Number(request.issue.minimum);
  if (origin === "string") {
    return { kind: "text-too-short", minimum };
  }
  if (origin === "array") {
    return { kind: "list-too-short", minimum };
  }
  return origin === "number" ? { kind: "number-too-small", minimum } : { kind: "fits-no-form" };
};

const mapTooBigToRefusal = (request: {
  readonly issue: z.core.$ZodIssueTooBig;
}): FieldRefusal<never> =>
  request.issue.origin === "array"
    ? { kind: "list-too-long", maximum: Number(request.issue.maximum) }
    : { kind: "fits-no-form" };

const mapMisformedTextToRefusal = <Form extends string>(
  request: Forms<Form> & {
    readonly issue: z.core.$ZodIssueInvalidStringFormat;
  },
): FieldRefusal<Form> => {
  const form = request.forms.find((known) => known === request.issue.format);
  return form === undefined ? { kind: "fits-no-form" } : { kind: "text-misformed", form };
};

const mapAllowedValuesToRefusal = (request: {
  readonly values: z.core.$ZodIssueInvalidValue["values"];
}): FieldRefusal<never> => ({
  kind: "value-not-allowed",
  allowed: request.values.filter(
    (allowed) => typeof allowed === "string" || typeof allowed === "number",
  ),
});

const mapInputToKeys = (request: { readonly input: unknown }): readonly string[] =>
  typeof request.input === "object" && request.input !== null ? Object.keys(request.input) : [];

const mapUnmatchedUnionToRefusal = (request: {
  readonly issue: z.core.$ZodIssueInvalidUnion;
}): FieldRefusal<never> => {
  const { discriminator, input } = request.issue;
  if (discriminator === undefined || !("options" in request.issue)) {
    return { kind: "fits-no-form" };
  }
  return mapInputToKeys({ input }).includes(discriminator)
    ? mapAllowedValuesToRefusal({ values: request.issue.options })
    : { kind: "missing" };
};

const mapRefusedKeyToRefusal = <Form extends string>(
  request: Forms<Form> & {
    readonly issue: z.core.$ZodIssueInvalidKey;
  },
): FieldRefusal<Form> => {
  const form = request.forms.find((known) =>
    request.issue.issues.some((held) => held.code === "invalid_format" && held.format === known),
  );
  return form === undefined ? { kind: "key-not-allowed" } : { kind: "text-misformed", form };
};

const mapRefusedValueToRefusal = <Form extends string>(
  request: Forms<Form> & { readonly issue: RefusedValue },
): FieldRefusal<Form> => {
  const { issue, forms } = request;
  if (issue.input === undefined) {
    return { kind: "missing" };
  }
  switch (issue.code) {
    case "invalid_type":
      return mapWrongTypeToRefusal({ issue });
    case "too_small":
      return mapTooSmallToRefusal({ issue });
    case "too_big":
      return mapTooBigToRefusal({ issue });
    case "invalid_format":
      return mapMisformedTextToRefusal({ issue, forms });
    case "invalid_value":
      return mapAllowedValuesToRefusal({ values: issue.values });
    case "invalid_key":
      return mapRefusedKeyToRefusal({ issue, forms });
    case "invalid_union":
      return mapUnmatchedUnionToRefusal({ issue });
    case "invalid_element":
    case "not_multiple_of":
    case "custom":
      return { kind: "fits-no-form" };
  }
};

const mapIssueToRefusedFields = <Form extends string>(
  request: Forms<Form> & {
    readonly issue: SchemaIssue;
  },
): readonly FieldRefused<FieldRefusal<Form>>[] => {
  const { issue, forms } = request;
  const path = issue.path.map((key) => (typeof key === "symbol" ? String(key) : key));
  return issue.code === "unrecognized_keys"
    ? createRefusedKeys({ path, keys: issue.keys })
    : [{ kind: "field-refused", path, refusal: mapRefusedValueToRefusal({ issue, forms }) }];
};

export const createDocumentFieldsReader =
  <Form extends string>({ forms }: Forms<Form>) =>
  <Schema extends z.ZodType>(request: {
    readonly schema: Schema;
    readonly document: unknown;
  }): Result<z.output<Schema>, readonly FieldRefused<FieldRefusal<Form>>[]> => {
    const parsed = request.schema.safeParse(request.document, { reportInput: true });
    return parsed.success
      ? { outcome: "ok", value: parsed.data }
      : {
          outcome: "failed",
          error: parsed.error.issues.flatMap((issue) => mapIssueToRefusedFields({ issue, forms })),
        };
  };

export const readDocumentFields = createDocumentFieldsReader<TextForm>({ forms: TEXT_FORMS });
