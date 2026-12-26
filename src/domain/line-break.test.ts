import { expect, it } from "vitest";

import { LINE_BREAK, SCRIPT_LINE_BREAK } from "./line-break.ts";

it.each([
  { character: "\n", text: true, script: true },
  { character: "\r", text: false, script: true },
  { character: "\u2028", text: false, script: true },
  { character: "\u2029", text: false, script: true },
  { character: " ", text: false, script: false },
])("distinguishes text and script breaks for $character", ({ character, text, script }) => {
  const textBreak = LINE_BREAK.test(character);
  const scriptBreak = SCRIPT_LINE_BREAK.test(character);

  expect(textBreak).toBe(text);
  expect(scriptBreak).toBe(script);
});
