import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import { ruleSetLocationSchema, ruleSetLocationTextSchema } from "./rule-set-location.ts";

describe("ruleSetLocationSchema", () => {
  it.each([".", "./"])("reads %s as the repository's root", (text) => {
    const location = ruleSetLocationSchema.parse(text);

    expect(location).toEqual({ location: "repo-root" });
  });

  it.each(["tools/rules", "./tools/rules"])("reads %s as a folder of the repository", (text) => {
    const location = ruleSetLocationSchema.parse(text);

    expect(location).toEqual({ location: "folder", path: "tools/rules" });
  });
});

describe("ruleSetLocationTextSchema", () => {
  it("takes the text of a location as it is", () => {
    const text = "./tools/rules";

    const read = ruleSetLocationTextSchema.parse(text);

    expect(read).toBe("./tools/rules");
  });

  it.each(["/tools", "../tools", "tools\\rules"])("refuses %s as no location", (text) => {
    const read = readDocumentFields({ schema: ruleSetLocationTextSchema, document: text });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "rule-set-location" },
        },
      ],
    });
  });
});
