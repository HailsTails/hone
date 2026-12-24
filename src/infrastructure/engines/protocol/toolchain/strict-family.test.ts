import { describe, expect, it, vi } from "vitest";

import { readStrictFamilyOption } from "./strict-family.ts";

describe("readStrictFamilyOption", () => {
  it.each([
    { answer: true, state: "on" },
    { answer: false, state: "off" },
  ])("takes TypeScript's own answer, $answer, for an option left unset", ({ answer, state }) => {
    const readStrictOption = vi.fn().mockReturnValue(answer);

    const read = readStrictFamilyOption({
      compiler: { getStrictOptionValue: readStrictOption },
      options: {},
      option: "strictNullChecks",
    });

    expect(read).toBe(state);
    expect(readStrictOption).toHaveBeenCalledExactlyOnceWith({}, "strictNullChecks");
  });

  it.each([
    { options: {}, state: "off" },
    { options: { strict: true }, state: "on" },
    { options: { strict: true, strictNullChecks: false }, state: "off" },
    { options: { strict: false, strictNullChecks: true }, state: "on" },
  ])("reads $options as $state where TypeScript doesn't offer its answer", ({ options, state }) => {
    const read = readStrictFamilyOption({ compiler: {}, options, option: "strictNullChecks" });

    expect(read).toBe(state);
  });
});
