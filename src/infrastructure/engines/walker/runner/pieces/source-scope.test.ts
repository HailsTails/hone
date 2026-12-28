import { describe, expect, it } from "vitest";

import * as sharedScope from "../../../protocol/check-scope/source-scope.ts";
import * as sourceScope from "./source-scope.ts";

describe("source-scope, the shared file classification as walker pieces import it", () => {
  it("offers pieces the shared classification the published walker helpers name, and nothing else", () => {
    const offered = { ...sourceScope };

    expect(offered).toStrictEqual({
      mapFileToRole: sharedScope.mapFileToRole,
      mapFileToCheckScopes: sharedScope.mapFileToCheckScopes,
      mapFileToFolderScope: sharedScope.mapFileToFolderScope,
      mapFileToScriptEligibility: sharedScope.mapFileToScriptEligibility,
      mapTestFileToKind: sharedScope.mapTestFileToKind,
      mapFileToTestEligibility: sharedScope.mapFileToTestEligibility,
      typeScriptSourceEligibility: sharedScope.typeScriptSourceEligibility,
      mapFileToSourceKind: sharedScope.mapFileToSourceKind,
    });
  });
});
