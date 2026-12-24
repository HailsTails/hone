import { describe, expect, it } from "vitest";

import * as sharedScope from "../../../protocol/check-scope/source-scope.ts";
import * as sourceScope from "./source-scope.ts";

describe("source-scope, the shared file classification as walker pieces import it", () => {
  it("offers pieces the shared classification the published walker helpers name, and nothing else", () => {
    const offered = { ...sourceScope };

    expect(offered).toStrictEqual({
      fileRoleOf: sharedScope.fileRoleOf,
      mapFileToCheckScopes: sharedScope.mapFileToCheckScopes,
      mapFileToFolderScope: sharedScope.mapFileToFolderScope,
      mapFileToScriptEligibility: sharedScope.mapFileToScriptEligibility,
      mapTestFileToKind: sharedScope.mapTestFileToKind,
      testFileEligibility: sharedScope.testFileEligibility,
      typeScriptSourceEligibility: sharedScope.typeScriptSourceEligibility,
      typeScriptSourceKindOf: sharedScope.typeScriptSourceKindOf,
    });
  });
});
