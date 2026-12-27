export type RecordsFormat = {
  readonly mapDocumentToText: (request: { readonly document: unknown }) => string;
};
