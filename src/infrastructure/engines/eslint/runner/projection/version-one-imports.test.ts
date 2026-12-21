import { describe, expect, it } from "vitest";

import { findVersionOneImports, mapVersionOneImportsToVersionTwo } from "./version-one-imports.ts";

describe("findVersionOneImports", () => {
  it("finds each version 1 plugin import with its import name and namespace, passing over other imports", () => {
    const text = `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";
import piece1 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";
import tseslint from "typescript-eslint";

export default [
  { plugins: { hone: piece0, "hone-cd2": piece1 }, rules: { "hone/no-class-authoring": "error", "hone-cd2/no-restricted-syntax": "error" } },
];
`;

    const found = findVersionOneImports({ text });

    expect(found).toEqual([
      {
        statement:
          'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";',
        importName: "piece0",
        namespace: "hone",
      },
      {
        statement:
          'import piece1 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";',
        importName: "piece1",
        namespace: "hone-cd2",
      },
    ]);
  });
});

describe("mapVersionOneImportsToVersionTwo", () => {
  it("binds a one-source namespace's import to the version 1 name and draws a two-source namespace's rules from each source, leaving the rest of the text as it was", () => {
    const text = `import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";
import piece1 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";
import tseslint from "typescript-eslint";

export default [
  { plugins: { hone: piece0, "hone-cd2": piece1 }, rules: { "hone/no-class-authoring": "error", "hone-cd2/no-restricted-syntax": "error" } },
];
`;
    const imports = [
      {
        statement:
          'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js";',
        importName: "piece0",
        namespace: "hone",
      },
      {
        statement:
          'import piece1 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";',
        importName: "piece1",
        namespace: "hone-cd2",
      },
    ];

    const mapped = mapVersionOneImportsToVersionTwo({
      text,
      imports,
      namespacePluginSpecifier: "@hailstails/hone/namespace-plugin",
      namespaces: [
        {
          namespace: "hone",
          sources: [
            "@hailstails/hone/reused-rules/typescript-eslint",
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/class-authoring.js",
          ],
          rules: [
            { rule: "no-class-authoring", source: 1 },
            { rule: "no-extraneous-class", source: 0 },
          ],
        },
        {
          namespace: "hone-cd2",
          sources: ["@hailstails/hone/reused-rules/eslint"],
          rules: [{ rule: "no-restricted-syntax", source: 0 }],
        },
      ],
    });

    expect(mapped).toEqual({
      text: `import piece0_create from "@hailstails/hone/namespace-plugin";
import piece0_0 from "@hailstails/hone/reused-rules/typescript-eslint";
import piece0_1 from "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/class-authoring.js";
const piece0 = piece0_create({ namespace: "hone", rules: { "no-class-authoring": piece0_1.rules["no-class-authoring"], "no-extraneous-class": piece0_0.rules["no-extraneous-class"] } });
import piece1 from "@hailstails/hone/reused-rules/eslint";
import tseslint from "typescript-eslint";

export default [
  { plugins: { hone: piece0, "hone-cd2": piece1 }, rules: { "hone/no-class-authoring": "error", "hone-cd2/no-restricted-syntax": "error" } },
];
`,
      droppedNamespaces: [],
    });
  });

  it("binds each version 1 namespace that no planned check draws on to an empty namespace plugin and names each as dropped", () => {
    const text = `import piece1 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";
import piece2 from "@hailstails/hone/mechanisms/eslint/CD-27/cd27/cd27.eslint-plugin.js";
export default [{ plugins: { "hone-cd2": piece1, "hone-cd27": piece2 } }];
`;
    const imports = [
      {
        statement:
          'import piece1 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";',
        importName: "piece1",
        namespace: "hone-cd2",
      },
      {
        statement:
          'import piece2 from "@hailstails/hone/mechanisms/eslint/CD-27/cd27/cd27.eslint-plugin.js";',
        importName: "piece2",
        namespace: "hone-cd27",
      },
    ];

    const mapped = mapVersionOneImportsToVersionTwo({
      text,
      imports,
      namespaces: [],
      namespacePluginSpecifier: "@hailstails/hone/namespace-plugin",
    });

    expect(mapped).toEqual({
      text: `import piece1_create from "@hailstails/hone/namespace-plugin";
const piece1 = piece1_create({ namespace: "hone-cd2", rules: {  } });
import piece2_create from "@hailstails/hone/namespace-plugin";
const piece2 = piece2_create({ namespace: "hone-cd27", rules: {  } });
export default [{ plugins: { "hone-cd2": piece1, "hone-cd27": piece2 } }];
`,
      droppedNamespaces: ["hone-cd2", "hone-cd27"],
    });
  });
});
