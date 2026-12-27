import { type EslintMajorBoundary, PROJECTION_DECLARATION_TEXT } from "../eslint-major-boundary.ts";

const NEAREST_LOOKUP_FLAG = "v10_config_lookup_from_file";

export const eslintBoundary: EslintMajorBoundary = {
  nearestLookup: { flags: [NEAREST_LOOKUP_FLAG] },
  declarationText: PROJECTION_DECLARATION_TEXT,
};
