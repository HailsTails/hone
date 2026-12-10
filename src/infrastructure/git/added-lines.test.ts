import { describe, expect, it } from "vitest";

import { mapPatchToAddedLines } from "./added-lines.ts";

describe("mapPatchToAddedLines", () => {
  it("gives each added line with its line number in the new text, passing over removed lines and headers", () => {
    const stdout = [
      "diff --git a/src/pack.ts b/src/pack.ts",
      "index 1111111..2222222 100644",
      "--- a/src/pack.ts",
      "+++ b/src/pack.ts",
      "@@ -3 +3,2 @@ export const pack = () => {",
      "-  run();",
      "+  const ports = createPorts();",
      "++++ text that starts with plus signs",
      "@@ -10,0 +11 @@",
      "+  run(ports);",
      "\\ No newline at end of file",
      "",
    ].join("\n");

    const addedLines = mapPatchToAddedLines({ stdout });

    expect(addedLines).toEqual([
      { line: 3, text: "  const ports = createPorts();" },
      { line: 4, text: "+++ text that starts with plus signs" },
      { line: 11, text: "  run(ports);" },
    ]);
  });

  it("gives no lines for a change that only removes", () => {
    const stdout = [
      "--- a/src/pack.ts",
      "+++ b/src/pack.ts",
      "@@ -4,2 +3,0 @@",
      "-a",
      "-b",
      "",
    ].join("\n");

    const addedLines = mapPatchToAddedLines({ stdout });

    expect(addedLines).toEqual([]);
  });
});
