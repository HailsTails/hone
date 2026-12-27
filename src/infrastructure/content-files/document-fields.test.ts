import { describe, expect, it } from "vitest";

import { STANDINGS } from "../../domain/language-layer/authored-item-types.ts";
import { pieceRuleSchema } from "../engines/eslint/runner/pieces/eslint-plugin-schema.ts";
import { baseRefusalSchema } from "../engines/protocol/child-measurement/base-refusal-schema.ts";
import { anchorSchema } from "../engines/protocol/runner-module/anchor-schema.ts";
import { checkSettingsWireSchema } from "../hone-config-file/check-settings-wire.ts";
import { readDocumentFields } from "./document-fields.ts";
import {
  allowCaseSchema,
  clauseSettingDeclarationsSchema,
} from "./rule-sets/rule-set-documents.ts";
import {
  caseWireSchema,
  recipeExampleWireSchema,
} from "./symptom-catalogues/symptom-catalogue-wire.ts";

describe("readDocumentFields", () => {
  it("gives the fields the schema reads", () => {
    const document = {
      name: "cast-at-a-boundary",
      title: "Cast at a boundary",
      standing: "accepted",
      owes: [{ rule: "types-tell-the-truth" }],
    };

    const fields = readDocumentFields({ schema: caseWireSchema, document });

    expect(fields).toEqual({ outcome: "ok", value: document });
  });

  it("refuses each field for what is wrong with it, at its own path", () => {
    const fields = readDocumentFields({
      schema: caseWireSchema,
      document: {
        name: "Cast at a boundary",
        title: "",
        standing: "agreed",
        owes: [{ case: "types-tell-the-truth" }],
      },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["name"],
          refusal: { kind: "text-misformed", form: "catalogue-name" },
        },
        { kind: "field-refused", path: ["title"], refusal: { kind: "text-too-short", minimum: 1 } },
        {
          kind: "field-refused",
          path: ["standing"],
          refusal: { kind: "value-not-allowed", allowed: STANDINGS },
        },
        { kind: "field-refused", path: ["owes", 0], refusal: { kind: "fits-no-form" } },
      ],
    });
  });

  it("refuses a field of another type apart from one that isn't there", () => {
    const fields = readDocumentFields({
      schema: caseWireSchema,
      document: { name: 7, title: "Cast at a boundary", owes: "types-tell-the-truth" },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: ["name"], refusal: { kind: "wrong-type", type: "string" } },
        { kind: "field-refused", path: ["standing"], refusal: { kind: "missing" } },
        { kind: "field-refused", path: ["owes"], refusal: { kind: "wrong-type", type: "array" } },
      ],
    });
  });

  it("refuses a field that has to be a function", () => {
    const fields = readDocumentFields({
      schema: pieceRuleSchema,
      document: { meta: { type: "problem" }, create: "loops" },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["create"],
          refusal: { kind: "wrong-type", type: "function" },
        },
      ],
    });
  });

  it("refuses each key the document may not hold at that key's own path", () => {
    const fields = readDocumentFields({
      schema: caseWireSchema,
      document: {
        name: "cast-at-a-boundary",
        title: "Cast at a boundary",
        standing: "accepted",
        owes: [{ rule: "types-tell-the-truth" }],
        why: "",
        by: "",
      },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: ["why"], refusal: { kind: "key-not-allowed" } },
        { kind: "field-refused", path: ["by"], refusal: { kind: "key-not-allowed" } },
      ],
    });
  });

  it("refuses a key that the record holding it does not take", () => {
    const fields = readDocumentFields({
      schema: clauseSettingDeclarationsSchema,
      document: { "": { default: "src" } },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: [""], refusal: { kind: "key-not-allowed" } }],
    });
  });

  it("names the form a key breaks where the record asks one of its keys", () => {
    const fields = readDocumentFields({
      schema: checkSettingsWireSchema,
      document: { "CD-15": { edition: "2" } },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["CD-15"],
          refusal: { kind: "text-misformed", form: "listed-address" },
        },
      ],
    });
  });

  it("gives the least a list may hold", () => {
    const fields = readDocumentFields({
      schema: caseWireSchema,
      document: {
        name: "cast-at-a-boundary",
        title: "Cast at a boundary",
        standing: "accepted",
        owes: [],
      },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["owes"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
      ],
    });
  });

  it("gives the most a list may hold", () => {
    const fields = readDocumentFields({
      schema: allowCaseSchema,
      document: { name: "kept", fileName: "a.ts", source: "", expectedLines: [4] },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["expectedLines"],
          refusal: { kind: "list-too-long", maximum: 0 },
        },
      ],
    });
  });

  it("gives the least a number may be, and the type a number must be", () => {
    const fields = readDocumentFields({
      schema: anchorSchema,
      document: { line: 0, column: "first" },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["line"],
          refusal: { kind: "number-too-small", minimum: 1 },
        },
        {
          kind: "field-refused",
          path: ["column"],
          refusal: { kind: "wrong-type", type: "number" },
        },
      ],
    });
  });

  it("asks for a whole number where a fraction is given", () => {
    const fields = readDocumentFields({
      schema: anchorSchema,
      document: { line: 1.5, column: 0 },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: ["line"], refusal: { kind: "wrong-type", type: "integer" } },
      ],
    });
  });

  it.each([
    { given: "nothing beside it", document: {} },
    { given: "the other fields", document: { target: "origin/main" } },
  ])("gives the kind that tells the forms apart as missing, given $given", ({ document }) => {
    const fields = readDocumentFields({ schema: baseRefusalSchema, document });

    expect(fields).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["kind"], refusal: { kind: "missing" } }],
    });
  });

  it("lists the kinds allowed when the kind that tells the forms apart is none of them", () => {
    const fields = readDocumentFields({
      schema: baseRefusalSchema,
      document: { kind: "target-absent", target: "origin/main" },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["kind"],
          refusal: {
            kind: "value-not-allowed",
            allowed: [
              "target-unreadable",
              "target-without-merge-base",
              "target-git-failed",
              "default-branch-unreadable",
              "default-branch-without-merge-base",
              "default-branch-git-failed",
              "base-revision-outside-history",
              "revision-without-merge-base",
            ],
          },
        },
      ],
    });
  });

  it("refuses an answer to a check whose text is no check address", () => {
    const fields = readDocumentFields({
      schema: recipeExampleWireSchema,
      document: { name: "a-let", title: "A let", answers: [{ check: "test-body", form: "a-let" }] },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["answers", 0, "check"],
          refusal: { kind: "text-misformed", form: "check-address" },
        },
      ],
    });
  });

  it("refuses the whole document at the empty path", () => {
    const fields = readDocumentFields({ schema: caseWireSchema, document: "accepted" });

    expect(fields).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: [], refusal: { kind: "wrong-type", type: "object" } }],
    });
  });
});
