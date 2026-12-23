import { describe, expect, it } from "vitest";

import type { UnreadableDetail } from "../../../domain/report/unreadable-detail.ts";
import { mapUnreadableDetailToText } from "./unreadable-detail-text.ts";

describe("mapUnreadableDetailToText", () => {
  it("passes Node's own words on as they are", () => {
    const detail: UnreadableDetail = {
      kind: "parser-text",
      parser: "node",
      text: "EACCES: permission denied",
    };

    const text = mapUnreadableDetailToText({ detail });

    expect(text).toBe("EACCES: permission denied");
  });

  it("words a path Hone refused apart from an install with no symptom catalogue", () => {
    const pathText = mapUnreadableDetailToText({ detail: { kind: "path-not-absolute" } });
    const catalogueText = mapUnreadableDetailToText({
      detail: { kind: "symptom-catalogue-missing" },
    });

    expect(pathText).toMatch(/\S/u);
    expect(catalogueText).toMatch(/\S/u);
    expect(pathText).not.toBe(catalogueText);
  });
});
