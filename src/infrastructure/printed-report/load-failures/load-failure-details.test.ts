import { describe, expect, it } from "vitest";

import {
  mapDetailsToLoadFailureLines,
  mapDetailsToLoadFailureText,
  mapFieldsToDetail,
} from "./load-failure-details.ts";

describe("mapFieldsToDetail", () => {
  it("joins the fields on one line, escaping the line breaks they hold", () => {
    const fields = ["engine-missing", "walker\r\nmissing"];

    const detail = mapFieldsToDetail({ fields });

    expect(detail).toBe("engine-missing walker\\r\\nmissing");
  });
});

describe("mapDetailsToLoadFailureLines", () => {
  it("starts every line as a load failure, in order", () => {
    const lines = mapDetailsToLoadFailureLines({ details: ["first one", "second two"] });

    expect(lines).toEqual(["load failure: first one", "load failure: second two"]);
  });
});

describe("mapDetailsToLoadFailureText", () => {
  it("ends every line with a line break", () => {
    const text = mapDetailsToLoadFailureText({ details: ["first one", "second two"] });

    expect(text).toBe("load failure: first one\nload failure: second two\n");
  });
});
