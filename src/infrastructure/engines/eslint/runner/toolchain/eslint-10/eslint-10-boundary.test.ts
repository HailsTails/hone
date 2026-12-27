import { describe, expect, it } from "vitest";

import { eslintBoundary } from "./eslint-10-boundary.ts";

describe("the ESLint 10 boundary", () => {
  it("asks for no lookup flag, since ESLint 10 looks up the nearest configuration by default", () => {
    const { nearestLookup } = eslintBoundary;

    expect(nearestLookup).toEqual({ flags: [] });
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
