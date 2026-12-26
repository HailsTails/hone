import { expect, it } from "vitest";

import { LINE_BREAK } from "./line-break.ts";

it.each([
  { text: "first\nsecond", lineBreak: "\n" },
  { text: "first\r\nsecond", lineBreak: "\r\n" },
])("matches the whole line break in $text", ({ text, lineBreak }) => {
  const match = LINE_BREAK.exec(text);

  expect(match).toEqual(expect.arrayContaining([lineBreak]));
});

it.each(["one line", "first\rsecond"])("finds no line break in %j", (text) => {
  const found = LINE_BREAK.test(text);

  expect(found).toBe(false);
});
