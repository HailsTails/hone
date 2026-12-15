import { describe, expect, it } from "vitest";

import { isTypeScriptFile } from "../../../../../domain/repository/typescript-file-extensions.ts";
import * as sharedScope from "../../../protocol/check-scope/source-scope.ts";
import * as sourceScope from "./source-scope.ts";

describe("source-scope, the shared file classification as walker pieces import it", () => {
  it("offers pieces only the shared file classification they use", () => {
    const offered = { ...sourceScope };

    expect(offered).toStrictEqual({
      fileRoleOf: sharedScope.fileRoleOf,
      isTypeScriptFile,
      mapFileToCheckScopes: sharedScope.mapFileToCheckScopes,
      mapFileToFolderScope: sharedScope.mapFileToFolderScope,
      mapTestFileToKind: sharedScope.mapTestFileToKind,
      testFileEligibility: sharedScope.testFileEligibility,
      typeScriptSourceEligibility: sharedScope.typeScriptSourceEligibility,
      typeScriptSourceKindOf: sharedScope.typeScriptSourceKindOf,
    });
  });
});
