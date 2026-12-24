import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import {
  findOneTestConstantForm,
  ONE_TEST_CONSTANT,
  type ReadConstantReaders,
} from "./one-test-constant.ts";
import { findPartialMatchForm, PARTIAL_OBJECT_MATCH, TYPE_ONLY_MATCH } from "./partial-match.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { findTestStepForm, TEST_STEP_FORMS } from "./test-steps.ts";
import { findValueBuiltTwiceForm, VALUE_BUILT_TWICE } from "./value-built-twice.ts";

type FormFinder = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly readReaders: ReadConstantReaders;
}) => TestBodyForm | undefined;

const FORM_FINDERS: readonly {
  readonly forms: readonly TestBodyForm[];
  readonly find: FormFinder;
}[] = [
  { forms: TEST_STEP_FORMS, find: findTestStepForm },
  { forms: [VALUE_BUILT_TWICE], find: findValueBuiltTwiceForm },
  { forms: [PARTIAL_OBJECT_MATCH, TYPE_ONLY_MATCH], find: findPartialMatchForm },
  { forms: [ONE_TEST_CONSTANT], find: findOneTestConstantForm },
];

export const findFormBinding = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly form: TestBodyForm;
}): CheckBinding | undefined =>
  request.bindings.find(
    ({ address, forms, edition }) =>
      forms?.[request.form.remedy.form] === address &&
      mapEditionToReach({ edition, introducedIn: request.form.introducedIn }) === "reached",
  );

export const listBoundFormFinders = (request: {
  readonly bindings: readonly CheckBinding[];
}): readonly FormFinder[] =>
  FORM_FINDERS.filter(({ forms }) =>
    forms.some((form) => findFormBinding({ bindings: request.bindings, form }) !== undefined),
  ).map(({ find }) => find);
