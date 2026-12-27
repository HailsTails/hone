export const PROJECTION_TYPE_TEXT = `{
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[]`;

export const PROJECTION_DECLARATION_TEXT = `declare const projection: ${PROJECTION_TYPE_TEXT};\nexport default projection;\n`;

export type NearestLookupOptions = { readonly flags: readonly string[] };

export type EslintMajorBoundary = {
  readonly nearestLookup: NearestLookupOptions;
  readonly declarationText: string;
};
