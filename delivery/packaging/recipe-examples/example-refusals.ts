import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../../src/domain/language-layer/check-address-text.ts";
import type {
  AnsweredForm,
  CheckContent,
} from "../../../src/domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { CheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type {
  BlockFlag,
  BlockFlagsPort,
  BlockTypeError,
  ConfigFlagsPort,
  FlaggedFormsPort,
  TypeErrorsPort,
} from "./block-verdicts-port.ts";
import type { ConfigBlock, ExampleBlock, PageBlock } from "./example-block.ts";
import type { ExamplePage, LocatedExample, ReadExamplePage } from "./example-pages.ts";
import type { ListedPiece } from "./listed-piece.ts";
import { findPiecesNotRun, type PieceRefusal } from "./pieces-not-run.ts";
import type { RecipeExampleFailure } from "./recipe-example-failure.ts";

type Addressed = { readonly check: CheckAddressText; readonly form: string };

export type ExampleRefusal =
  | PieceRefusal
  | (LocatedExample & { readonly kind: "page-unreadable"; readonly detail: string })
  | (LocatedExample & { readonly kind: "block-file-misnamed"; readonly file: string })
  | (Addressed & { readonly kind: "form-without-an-example" })
  | (LocatedExample & Addressed & { readonly kind: "example-answers-no-form" })
  | (LocatedExample & {
      readonly kind: "example-without-before-block" | "example-without-after-block";
    })
  | (LocatedExample &
      Addressed & {
        readonly kind: "flagged-form-not-named";
        readonly named: readonly string[];
      })
  | (LocatedExample & {
      readonly kind: "after-block-flagged";
      readonly position: number;
      readonly check: CheckAddressText;
      readonly lines: readonly number[];
    })
  | (LocatedExample & {
      readonly kind: "after-block-does-not-compile";
      readonly position: number;
      readonly message: string;
    })
  | { readonly kind: "diagnostic-outside-the-blocks"; readonly message: string }
  | { readonly kind: "verdicts-failed"; readonly failure: RecipeExampleFailure };

type FormedCheck = Pick<CheckContent, "name" | "symptom" | "forms">;

export type ExamplesProof = {
  readonly checks: readonly FormedCheck[];
  readonly pages: readonly ExamplePage[];
  readonly typeErrors: TypeErrorsPort;
  readonly pieces: readonly ListedPiece[];
  readonly bindings: readonly CheckBinding[];
  readonly flags: BlockFlagsPort;
  readonly configFlags: ConfigFlagsPort;
  readonly flaggedForms: FlaggedFormsPort;
};

const mapAnswerToAddressed = (request: { readonly answer: AnsweredForm }): Addressed => ({
  check: mapCheckToAddressText({ check: request.answer.check }),
  form: request.answer.form,
});

const listDeclaredForms = (request: {
  readonly checks: readonly FormedCheck[];
}): readonly Addressed[] =>
  request.checks.flatMap((check) =>
    check.forms.map(({ name }) => ({ check: mapCheckToAddressText({ check }), form: name })),
  );

const findAddressed = (request: {
  readonly among: readonly Addressed[];
  readonly wanted: Addressed;
}): Addressed | undefined =>
  request.among.find(
    ({ check, form }) => check === request.wanted.check && form === request.wanted.form,
  );

const listUnreadable = (request: { readonly page: ExamplePage }): readonly ExampleRefusal[] => {
  const { page } = request;
  return page.kind === "unreadable"
    ? [
        {
          kind: "page-unreadable",
          recipe: page.recipe,
          example: page.example,
          detail: page.detail,
        },
      ]
    : [];
};

const listAnswers = (request: { readonly page: ReadExamplePage }): readonly Addressed[] =>
  request.page.answers.map((answer) => mapAnswerToAddressed({ answer }));

const listUnanswered = (request: {
  readonly declared: readonly Addressed[];
  readonly answered: readonly Addressed[];
}): readonly ExampleRefusal[] =>
  request.declared
    .filter((wanted) => findAddressed({ among: request.answered, wanted }) === undefined)
    .map((unanswered) => ({ kind: "form-without-an-example", ...unanswered }));

const listFormless = (request: {
  readonly declared: readonly Addressed[];
  readonly page: ReadExamplePage;
}): readonly ExampleRefusal[] =>
  listAnswers(request)
    .filter((wanted) => findAddressed({ among: request.declared, wanted }) === undefined)
    .map((formless) => ({
      kind: "example-answers-no-form",
      recipe: request.page.recipe,
      example: request.page.example,
      ...formless,
    }));

const listBlockless = (request: { readonly page: ReadExamplePage }): readonly ExampleRefusal[] => {
  const { after, before, example, recipe } = request.page;
  if (before === undefined) {
    return [{ kind: "example-without-before-block", recipe, example }];
  }
  return after.length === 0 ? [{ kind: "example-without-after-block", recipe, example }] : [];
};

const listMisnamed = (request: { readonly page: ReadExamplePage }): readonly ExampleRefusal[] => {
  const { misnamedFiles, example, recipe } = request.page;
  return misnamedFiles.map((file) => ({ kind: "block-file-misnamed", recipe, example, file }));
};

type AfterBlocks = {
  readonly typescript: readonly ExampleBlock[];
  readonly configs: readonly ConfigBlock[];
};

const mapPageToAfterBlocks = (request: { readonly page: ReadExamplePage }): AfterBlocks => {
  const { after, example, recipe } = request.page;
  const located = after.map((block, index) => ({ recipe, example, position: index + 1, block }));
  return {
    typescript: located.flatMap(({ block, ...at }) =>
      block.kind === "typescript" ? [{ ...at, source: block.source }] : [],
    ),
    configs: located.flatMap(({ block, ...at }) =>
      block.kind === "configs" ? [{ ...at, files: block.files }] : [],
    ),
  };
};

const mapTypeErrorToRefusal = (request: { readonly error: BlockTypeError }): ExampleRefusal => {
  const { error } = request;
  return error.kind === "outside-the-blocks"
    ? { kind: "diagnostic-outside-the-blocks", message: error.message }
    : {
        kind: "after-block-does-not-compile",
        recipe: error.block.recipe,
        example: error.block.example,
        position: error.block.position,
        message: error.message,
      };
};

const mapFlagsToRefusals = (request: {
  readonly flags: Result<readonly BlockFlag[], RecipeExampleFailure>;
}): readonly ExampleRefusal[] =>
  request.flags.outcome === "failed"
    ? [{ kind: "verdicts-failed", failure: request.flags.error }]
    : request.flags.value.map(({ block, check, lines }) => ({
        kind: "after-block-flagged",
        recipe: block.recipe,
        example: block.example,
        position: block.position,
        check,
        lines,
      }));

type ProvenAnswer = LocatedExample & Addressed & { readonly block: PageBlock };

const mapPageToProvenAnswers = (request: {
  readonly page: ReadExamplePage;
}): readonly ProvenAnswer[] => {
  const { before, example, recipe } = request.page;
  return before === undefined
    ? []
    : listAnswers(request).map((answer) => ({ recipe, example, block: before, ...answer }));
};

const listUnnamed = async (request: {
  readonly proven: ProvenAnswer;
  readonly flaggedForms: FlaggedFormsPort;
  readonly bindings: readonly CheckBinding[];
}): Promise<readonly ExampleRefusal[]> => {
  const { recipe, example, block, check, form } = request.proven;
  const named = await request.flaggedForms.read({
    block,
    check,
    bindings: request.bindings,
  });
  if (named.outcome === "failed") {
    return [{ kind: "verdicts-failed", failure: named.error }];
  }
  return named.value.includes(form)
    ? []
    : [{ kind: "flagged-form-not-named", recipe, example, check, form, named: named.value }];
};

export const findExampleRefusals = async (
  proof: ExamplesProof,
): Promise<readonly ExampleRefusal[]> => {
  const pages = proof.pages.flatMap((page) => (page.kind === "read" ? [page] : []));
  const declared = listDeclaredForms(proof);
  const answered = pages.flatMap((page) => listAnswers({ page }));
  const after = pages.map((page) => mapPageToAfterBlocks({ page }));
  const blocks = after.flatMap(({ typescript }) => typescript);
  const configs = after.flatMap(({ configs }) => configs);
  const proven = pages.flatMap((page) => mapPageToProvenAnswers({ page }));
  const [flags, configFlags, unnamed] = await Promise.all([
    proof.flags.read({ blocks, bindings: proof.bindings }),
    proof.configFlags.read({ blocks: configs, bindings: proof.bindings }),
    Promise.all(proven.map((each) => listUnnamed({ ...proof, proven: each }))),
  ]);
  return [
    ...findPiecesNotRun(proof),
    ...proof.pages.flatMap((page) => listUnreadable({ page })),
    ...listUnanswered({ declared, answered }),
    ...pages.flatMap((page) => listFormless({ declared, page })),
    ...pages.flatMap((page) => listBlockless({ page })),
    ...pages.flatMap((page) => listMisnamed({ page })),
    ...proof.typeErrors.read({ blocks }).map((error) => mapTypeErrorToRefusal({ error })),
    ...mapFlagsToRefusals({ flags }),
    ...mapFlagsToRefusals({ flags: configFlags }),
    ...unnamed.flat(),
  ];
};
