import type { AuthorisedLocation, CatalogueNote } from "./hone-record.ts";

const mapReachToCatalogueNotes = (request: {
  readonly symptom: AuthorisedLocation["symptom"];
  readonly reach: AuthorisedLocation["reach"];
}): readonly CatalogueNote[] =>
  request.reach.reaches === "unknown-check"
    ? [{ kind: "unknown-check", symptom: request.symptom, check: request.reach.check }]
    : [];

const mapHoldingToCatalogueNotes = (request: {
  readonly holding: AuthorisedLocation["holding"];
}): readonly CatalogueNote[] => {
  const { holding } = request;
  return holding.held === "stated" && holding.owing.matches === "not-the-catalogue"
    ? [holding.owing.note]
    : [];
};

export const mapAuthorisedLocationToCatalogueNotes = (request: {
  readonly record: AuthorisedLocation;
}): readonly CatalogueNote[] => {
  const { symptom, reach, holding } = request.record;
  return [
    ...mapReachToCatalogueNotes({ symptom, reach }),
    ...mapHoldingToCatalogueNotes({ holding }),
  ];
};
