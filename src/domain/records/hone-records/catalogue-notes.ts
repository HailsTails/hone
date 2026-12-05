import type { AuthorisedLocation, CatalogueNote } from "./hone-record.ts";

const mapReachToCatalogueNotes = (request: {
  readonly record: AuthorisedLocation;
}): readonly CatalogueNote[] => {
  const { record } = request;
  return record.reach.reaches === "unknown-check"
    ? [{ kind: "unknown-check", symptom: record.symptom, check: record.reach.check }]
    : [];
};

const mapHoldingToCatalogueNotes = (request: {
  readonly record: AuthorisedLocation;
}): readonly CatalogueNote[] => {
  const { holding } = request.record;
  return holding.held === "stated" && holding.owing.matches === "not-the-catalogue"
    ? [holding.owing.note]
    : [];
};

export const mapAuthorisedLocationToCatalogueNotes = (request: {
  readonly record: AuthorisedLocation;
}): readonly CatalogueNote[] => [
  ...mapReachToCatalogueNotes(request),
  ...mapHoldingToCatalogueNotes(request),
];
