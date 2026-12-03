import { describe, expect, it } from "vitest";

import { createNamespacePluginText } from "./namespace-plugin-text.ts";

describe("createNamespacePluginText", () => {
  it("imports a namespace's one module under the import name and uses it as the plugin", () => {
    const text = createNamespacePluginText({
      importName: "piece0",
      specifiers: ["./tools/class.ts"],
      rules: [{ rule: "no-class-authoring", source: 0 }],
    });

    expect(text).toEqual({
      imports: ['import piece0 from "./tools/class.ts";'],
      plugin: "piece0",
    });
  });

  it("imports each module a namespace draws on and gives a plugin holding each selected rule from its own module", () => {
    const text = createNamespacePluginText({
      importName: "plugin1",
      specifiers: ["./tools/class.ts", "./tools/loops.ts"],
      rules: [
        { rule: "no-class-authoring", source: 0 },
        { rule: "no-for-of", source: 1 },
      ],
    });

    expect(text).toEqual({
      imports: [
        'import plugin1_0 from "./tools/class.ts";',
        'import plugin1_1 from "./tools/loops.ts";',
      ],
      plugin:
        '{ rules: { "no-class-authoring": plugin1_0.rules["no-class-authoring"], "no-for-of": plugin1_1.rules["no-for-of"] } }',
    });
  });
});
