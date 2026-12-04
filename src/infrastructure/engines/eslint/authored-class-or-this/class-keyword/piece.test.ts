import { assert, describe, expect, it } from "vitest";

import { catalogueNameOf } from "../../../../../domain/language-layer/catalogue-name.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { readNamedPiece } from "../../../named-piece.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import classKeyword from "./piece.json" with { type: "json" };

describe("authored class ESLint declarations", () => {
  it("names the class authoring rule in Hone's shared plugin rules", () => {
    const settings = eslintPieceSettingsSchema.safeParse(classKeyword.settings);

    expect(settings).toEqual({
      success: true,
      data: {
        pluginNamespace: "hone",
        pluginModule: "class-authoring.ts",
        rule: "no-class-authoring",
      },
    });
  });

  it("reuses typescript-eslint's rule for the check for classes with only static members", () => {
    const path = createDefaultPathPort({});
    const installRoot = path.join({ segments: [import.meta.dirname, "../../../../../../"] });
    const piece = readNamedPiece({
      mechanism: "eslint",
      fileText: createDefaultFileTextPort({}),
      path,
      installRoot,
      ruleSetRoot: installRoot,
      symptom: catalogueNameOf("authored-class-or-this"),
      check: catalogueNameOf("static-members-only"),
    });
    assert(piece.outcome === "ok");
    const parsed = eslintPieceSettingsSchema.safeParse(piece.value.settings);

    expect(parsed).toEqual({
      success: true,
      data: {
        pluginNamespace: "hone",
        reuses: "typescript-eslint",
        rule: "no-extraneous-class",
      },
    });
  });
});
