import { describe, expect, it } from "vitest";

import { eslintBoundary } from "./eslint-9-boundary.ts";

describe("the ESLint 9 boundary", () => {
  it("asks for the nearest-to-file lookup by the flag ESLint 9 names for it", () => {
    const { nearestLookup } = eslintBoundary;

    expect(nearestLookup).toEqual({ flags: ["v10_config_lookup_from_file"] });
  });

  it("declares the projection as the list of configuration blocks Hone writes, importing no package", () => {
    const { declarationText } = eslintBoundary;

    expect(declarationText).toBe(`declare const projection: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[];
export default projection;
`);
  });
});
