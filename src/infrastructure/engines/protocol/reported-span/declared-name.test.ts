import { describe, expect, it } from "vitest";

import { mapSpanTextToDeclaredName } from "./declared-name.ts";

describe("mapSpanTextToDeclaredName", () => {
  it.each([
    { form: "a plain identifier", spanText: "GIT_DIR", name: "GIT_DIR" },
    { form: "a typed parameter", spanText: "my_param: string", name: "my_param" },
    { form: "an optional parameter", spanText: "opt_param?: number", name: "opt_param" },
    { form: "a definite assignment", spanText: "Definite_Var!: string", name: "Definite_Var" },
    { form: "a parameter property", spanText: "Prop_Param: string", name: "Prop_Param" },
    { form: "a private member", spanText: "#Private_Field", name: "Private_Field" },
    { form: "an escaped identifier", spanText: "Ident\\u0041_Esc", name: "IdentA_Esc" },
    { form: "a braced escape", spanText: "Ident\\u{41}_Esc", name: "IdentA_Esc" },
    { form: "a double-quoted key", spanText: '"GIT_INDEX_FILE"', name: "GIT_INDEX_FILE" },
    { form: "a single-quoted key", spanText: "'Odd_Name'", name: "Odd_Name" },
    { form: "a quoted key with an escape", spanText: '"a\\u0042_c"', name: "aB_c" },
    { form: "a quoted key with a hex escape", spanText: "'a\\x42_c'", name: "aB_c" },
    { form: "a quoted key with an escaped quote", spanText: "'it\\'s_x'", name: "it's_x" },
    {
      form: "a quoted key with a single-character escape",
      spanText: '"tab\\tkey"',
      name: "tab\tkey",
    },
    { form: "a quoted key with a line continuation", spanText: '"a\\\nb"', name: "ab" },
  ])("reads the name $form declares", ({ spanText, name }) => {
    const declared = mapSpanTextToDeclaredName(spanText);

    expect(declared).toStrictEqual({ kind: "name", name });
  });

  it.each([
    { form: "a computed key", spanText: "[key]" },
    { form: "a numeric key", spanText: "1" },
    { form: "an unterminated quote", spanText: "'Odd_Name" },
    { form: "an empty span", spanText: "" },
  ])("reads no name from $form", ({ spanText }) => {
    const declared = mapSpanTextToDeclaredName(spanText);

    expect(declared).toStrictEqual({ kind: "unread" });
  });
});
