import type { ReviewLens } from "./lensed-item-types.ts";
import type { Pointed, Symptom } from "./symptom-catalogue.ts";

export type ReviewSources = {
  readonly symptomFile?: string;
  readonly pointFiles: readonly string[];
  readonly lenses: readonly ReviewLens[];
};

const mapPointedToItem = (pointed: Pointed) =>
  pointed.kind === "rule" ? pointed.rule : pointed.principle;

export const createReviewSources = (request: {
  readonly symptom: Pick<Symptom, "sourceFile" | "mayIndicate">;
}): ReviewSources => {
  const { sourceFile, mayIndicate } = request.symptom;
  const pointedItems = mayIndicate.flatMap(({ points }) => points.map(mapPointedToItem));
  const pointFiles = [
    ...new Set(
      pointedItems.flatMap((pointedItem) =>
        pointedItem.sourceFile === undefined ? [] : [pointedItem.sourceFile],
      ),
    ),
  ];
  const lenses = [...new Set(pointedItems.flatMap((pointedItem) => pointedItem.lenses ?? []))];
  return sourceFile === undefined
    ? { pointFiles, lenses }
    : { symptomFile: sourceFile, pointFiles, lenses };
};
