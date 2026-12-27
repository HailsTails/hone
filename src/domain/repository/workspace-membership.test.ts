import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "./repo-path.ts";
import { mapManifestToWorkspaceMembership } from "./workspace-membership.ts";

describe("mapManifestToWorkspaceMembership", () => {
  it.each([
    { manifest: "package.json", globs: [], membership: "member" },
    { manifest: "packages/orders/package.json", globs: ["packages/*"], membership: "member" },
    { manifest: "packages/orders/package.json", globs: ["./packages/*/"], membership: "member" },
    { manifest: "apps/web/admin/package.json", globs: ["apps/**"], membership: "member" },
    { manifest: "tools/lint/package.json", globs: ["tools/lint"], membership: "member" },
    { manifest: "tools/lint/rules/package.json", globs: ["tools/lint"], membership: "outside" },
    { manifest: "test/fixtures/vue/package.json", globs: ["packages/*"], membership: "outside" },
    { manifest: "packages/orders/package.json", globs: [], membership: "outside" },
    {
      manifest: "packages/legacy/package.json",
      globs: ["packages/*", "!packages/legacy"],
      membership: "outside",
    },
    {
      manifest: "packages/core/package.json",
      globs: ["packages/{fixtures,core}"],
      membership: "member",
    },
    { manifest: "apps/web/package.json", globs: ["{apps,packages}/*"], membership: "member" },
    { manifest: "apps/web/package.json", globs: ["{apps,{tools,libs}}/*"], membership: "member" },
    { manifest: "libs/ui/package.json", globs: ["{apps,{tools,libs}}/*"], membership: "member" },
    {
      manifest: "packages/orders/fixtures/vue/package.json",
      globs: ["packages/**", "!**/{fixtures,tests}/**"],
      membership: "outside",
    },
  ] as const)(
    "names $manifest under $globs a workspace $membership",
    ({ manifest, globs, membership }) => {
      const path = createRepoPath(manifest);
      assert(path.outcome === "ok");

      const read = mapManifestToWorkspaceMembership({ manifest: path.value, globs });

      expect(read).toBe(membership);
    },
  );
});
