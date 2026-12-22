export type ImportedKind = "authorised-location" | "file-carve-out";

export type ImportRefusal =
  | { readonly kind: "edited" }
  | {
      readonly kind: "source-not-listing";
      readonly source: string;
      readonly file: string;
      readonly listing: string;
    };

const mapRefusalToReason = (request: { readonly refusal: ImportRefusal }): string => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "edited":
      return "the imported record was edited since the base revision";
    case "source-not-listing":
      return `the record is new since the base revision, and its provenance source ${refusal.source} is not an entry at the base revision listing ${refusal.file} under ${refusal.listing}`;
  }
};

const mapImportedKindToWayOut = (request: { readonly importedKind: ImportedKind }): string => {
  switch (request.importedKind) {
    case "authorised-location":
      return "give it a whyChain";
    case "file-carve-out":
      return "give it a whyChain, or remove its provenance to keep it as debt";
  }
};

export const mapImportRefusalToDetail = (request: {
  readonly refusal: ImportRefusal;
  readonly importedKind: ImportedKind;
}): string => `${mapRefusalToReason(request)}: ${mapImportedKindToWayOut(request)}`;
