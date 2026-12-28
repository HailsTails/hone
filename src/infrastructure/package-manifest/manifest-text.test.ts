import { describe, expect, it } from "vitest";

import { mapManifestToText } from "./manifest-text.ts";

describe("mapManifestToText", () => {
  it("writes the manifest as pnpm writes one, two spaces deep and closed by a newline", () => {
    const text = mapManifestToText({
      manifest: {
        private: true,
        type: "module",
        packageManager: "pnpm@9.1.0",
        scripts: { build: "tsc" },
        devDependencies: { typescript: "5.4.2" },
      },
    });

    expect(text).toBe(
      '{\n  "private": true,\n  "type": "module",\n  "packageManager": "pnpm@9.1.0",\n  "scripts": {\n    "build": "tsc"\n  },\n  "devDependencies": {\n    "typescript": "5.4.2"\n  }\n}\n',
    );
  });
});
