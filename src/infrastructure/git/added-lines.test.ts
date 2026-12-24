import { describe, expect, it } from "vitest";

import { mapPatchToAddedLines } from "./added-lines.ts";

describe("mapPatchToAddedLines", () => {
  it("gives each added line with its line number in the new text, passing over removed lines and headers", () => {
    const stdout =
      "diff --git a/src/pack.ts b/src/pack.ts\nindex 1111111..2222222 100644\n--- a/src/pack.ts\n+++ b/src/pack.ts\n@@ -3 +3,2 @@ export const pack = () => {\n-  run();\n+  const ports = createPorts();\n++++ text that starts with plus signs\n@@ -10,0 +11 @@\n+  run(ports);\n\\ No newline at end of file\n";

    const addedLines = mapPatchToAddedLines({ stdout });

    expect(addedLines).toEqual([
      { line: 3, text: "  const ports = createPorts();" },
      { line: 4, text: "+++ text that starts with plus signs" },
      { line: 11, text: "  run(ports);" },
    ]);
  });

  it("gives no lines for a change that only removes", () => {
    const stdout =
      "--- a/src/pack.ts\n+++ b/src/pack.ts\n@@ -4,2 +3,0 @@\n-a\n-b\n--- a/src/other.ts\n+++ b/src/other.ts\n";

    const addedLines = mapPatchToAddedLines({ stdout });

    expect(addedLines).toEqual([]);
  });
});
