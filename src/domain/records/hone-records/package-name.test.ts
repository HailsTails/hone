import { describe, expect, it } from "vitest";

import { isPackageName } from "./package-name.ts";

describe("isPackageName", () => {
  it.each(["lodash", "@scope/pkg"])("holds %s as one direct outside dependency's name", (text) => {
    const held = isPackageName(text);

    expect(held).toBe(true);
  });

  it.each(["lodash/fp", "@scope/pkg/sub", "@/lib", "~/lib", "#lib", "node:", ""])(
    "does not hold %s as a package's name",
    (text) => {
      const held = isPackageName(text);

      expect(held).toBe(false);
    },
  );
});
