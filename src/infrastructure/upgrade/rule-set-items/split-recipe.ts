import { z } from "zod";

import type { FieldRefused } from "../../../domain/json-values/field-refused.ts";
import { mapCheckNamesToAddressText } from "../../../domain/language-layer/check-address-text.ts";
import { LINE_BREAK } from "../../../domain/line-break.ts";
import type { Result } from "../../../domain/result.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import type { ExampleTexts, SplitRecipe } from "../../content-files/item-folders/found-item.ts";
import {
  type ItemTexts,
  mapLinesToBody,
  mapLinesToScan,
  mapTitleToAnchor,
} from "../../content-files/item-folders/item-text.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";
import { recipeExampleWireSchema } from "../../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { createFactsText } from "./facts-text.ts";

const recipeFactsSchema = z.looseObject({
  examples: z
    .array(
      z.strictObject({
        anchor: recipeExampleWireSchema.shape.name,
        answers: recipeExampleWireSchema.shape.answers,
      }),
    )
    .optional(),
});

type HeldExample = NonNullable<z.output<typeof recipeFactsSchema>["examples"]>[number];

type Section = {
  readonly title: string;
  readonly anchor: string;
  readonly lines: readonly string[];
};

type ExamplesPart = {
  readonly before: readonly string[];
  readonly heading: readonly string[];
  readonly introduction: readonly string[];
  readonly sections: readonly Section[];
  readonly after: readonly string[];
};

export type UnmatchedExamples = {
  readonly examples: readonly string[];
  readonly headings: readonly string[];
};

type SplitPage = { readonly recipe: string; readonly taken: readonly Section[] };

const EXAMPLES_HEADING = /^## Examples\s*$/;

const PART_HEADING = /^##? /;

const EXAMPLE_HEADING = /^### /;

const listHeadingPlaces = (request: {
  readonly lines: readonly string[];
  readonly heading: RegExp;
}): readonly number[] => {
  const { blocks } = mapLinesToScan(request);
  return request.lines.flatMap((line, at) =>
    request.heading.test(line) &&
    !blocks.some(({ closing, opening }) => at > opening && at < closing)
      ? [at]
      : [],
  );
};

const createPageText = (request: { readonly parts: readonly (readonly string[])[] }): string => {
  const texts = request.parts
    .map((lines) => mapLinesToBody({ lines }))
    .filter((text) => text.length > 0);
  return `${texts.join("\n\n")}\n`;
};

const mapLineToSection = (request: {
  readonly lines: readonly string[];
  readonly start: number;
  readonly end: number;
}): Section => {
  const title = (request.lines[request.start] ?? "").replace(EXAMPLE_HEADING, "").trim();
  return {
    title,
    anchor: mapTitleToAnchor({ title }),
    lines: request.lines.slice(request.start, request.end),
  };
};

const mapLinesToExamplesPart = (request: { readonly lines: readonly string[] }): ExamplesPart => {
  const { lines } = request;
  const opening = listHeadingPlaces({ lines, heading: EXAMPLES_HEADING })[0] ?? lines.length;
  const closing =
    listHeadingPlaces({ lines, heading: PART_HEADING }).find((at) => at > opening) ?? lines.length;
  const starts = listHeadingPlaces({ lines, heading: EXAMPLE_HEADING }).filter(
    (at) => at > opening && at < closing,
  );
  return {
    before: lines.slice(0, opening),
    heading: lines.slice(opening, opening + 1),
    introduction: lines.slice(opening + 1, starts[0] ?? closing),
    sections: starts.map((start, index) =>
      mapLineToSection({ lines, start, end: starts[index + 1] ?? closing }),
    ),
    after: lines.slice(closing),
  };
};

const mapPageToSplit = (request: {
  readonly page: string;
  readonly anchors: readonly string[];
}): SplitPage => {
  const part = mapLinesToExamplesPart({ lines: request.page.split(LINE_BREAK) });
  const taken = request.anchors.flatMap(
    (anchor) => part.sections.find((section) => section.anchor === anchor) ?? [],
  );
  const kept = [
    part.introduction,
    ...part.sections.filter((section) => !taken.includes(section)).map(({ lines }) => lines),
  ].filter((lines) => lines.some((line) => line.trim().length > 0));
  const heading = kept.length === 0 ? [] : part.heading;
  return {
    recipe: createPageText({ parts: [part.before, heading, ...kept, part.after] }),
    taken,
  };
};

const createExampleTexts = (request: {
  readonly example: HeldExample;
  readonly section: Section | undefined;
}): ExampleTexts => {
  const { example, section } = request;
  return {
    name: example.anchor,
    page: createPageText({
      parts: [[`# ${section?.title ?? example.anchor}`], section?.lines.slice(1) ?? []],
    }),
    facts: createFactsText({
      facts: {
        answers: example.answers.map(({ check, form }) => ({
          check: mapCheckNamesToAddressText(check),
          form,
        })),
      },
    }),
  };
};

export const mapPageToUnmatched = (request: {
  readonly page: string;
  readonly examples: readonly string[];
}): UnmatchedExamples => {
  const { sections } = mapLinesToExamplesPart({ lines: request.page.split(LINE_BREAK) });
  const anchors = sections.map(({ anchor }) => anchor);
  return {
    examples: request.examples.filter((example) => !anchors.includes(example)),
    headings: sections
      .filter(({ anchor }) => !request.examples.includes(anchor))
      .map(({ title }) => title),
  };
};

export const mapRecipeToSplit = (
  recipe: ItemTexts,
): Result<SplitRecipe, readonly FieldRefused[]> => {
  const document = mapTextToJson({ text: recipe.facts });
  if (document.outcome === "failed") {
    return { outcome: "ok", value: { recipe, examples: [] } };
  }
  const held = readDocumentFields({ schema: recipeFactsSchema, document: document.value });
  if (held.outcome === "failed") {
    return held;
  }
  const { examples, ...facts } = held.value;
  if (examples === undefined) {
    return { outcome: "ok", value: { recipe, examples: [] } };
  }
  const page = mapPageToSplit({
    page: recipe.page,
    anchors: examples.map(({ anchor }) => anchor),
  });
  return {
    outcome: "ok",
    value: {
      recipe: { page: page.recipe, facts: createFactsText({ facts }) },
      examples: examples.map((example) =>
        createExampleTexts({
          example,
          section: page.taken.find(({ anchor }) => anchor === example.anchor),
        }),
      ),
    },
  };
};
