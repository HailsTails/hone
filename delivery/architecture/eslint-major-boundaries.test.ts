import { describe, expect, it } from "vitest";

import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { ESLINT_MAJOR_BOUNDARIES } from "./eslint-major-boundaries.ts";
import { findImportsOutside } from "./import-confinement.ts";

describe("ESLINT_MAJOR_BOUNDARIES", () => {
  it("finds eslint and eslint-9 imported in any form, at the root and in a folder, and no package whose name they only begin", () => {
    const outside = findImportsOutside({
      sources: [
        {
          file: "hone.eslint.d.mts",
          imports: [{ specifier: "eslint", form: "type-only" }],
        },
        {
          file: "src/infrastructure/engines/eslint/runner/hone.eslint.d.mts",
          imports: [
            { specifier: "eslint-9/side-effect", form: "value" },
            { specifier: "eslint-plugin", form: "value" },
            { specifier: "zod", form: "value" },
            { specifier: "eslint-9", form: "dynamic" },
          ],
        },
        {
          file: "delivery/install-proof/consumer-proof/eslint.config.mjs",
          imports: [{ specifier: "eslint", form: "value" }],
        },
      ],
      boundaries: ESLINT_MAJOR_BOUNDARIES,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    expect(outside).toEqual([
      {
        boundary: "no ESLint major",
        file: "hone.eslint.d.mts",
        specifier: "eslint",
        form: "type-only",
      },
      {
        boundary: "no ESLint major",
        file: "src/infrastructure/engines/eslint/runner/hone.eslint.d.mts",
        specifier: "eslint-9/side-effect",
        form: "value",
      },
      {
        boundary: "no ESLint major",
        file: "src/infrastructure/engines/eslint/runner/hone.eslint.d.mts",
        specifier: "eslint-9",
        form: "dynamic",
      },
    ]);
  });
});
