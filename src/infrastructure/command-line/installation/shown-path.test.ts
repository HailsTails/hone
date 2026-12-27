import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "./package-link.ts";
import { mapTargetToShown, createShownPath } from "./shown-path.ts";

const WINDOWS = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\work" });

const REPO_ROOT = "C:\\work\\my repo";

const STORE_ROOT =
  "C:\\work\\my repo\\node_modules\\.pnpm\\@hailstails+hone@1.0.0\\node_modules\\@hailstails\\hone";

describe("createShownPath", () => {
  it.each([
    { target: "C:\\work\\my repo\\disciplines.json", shown: "disciplines.json" },
    {
      target: "C:\\work\\my repo\\node_modules\\@hailstails\\hone\\rules\\CD-15\\README.md",
      shown: "node_modules/@hailstails/hone/rules/CD-15/README.md",
    },
    {
      target: "C:\\work\\shared\\rules\\TM-1\\discipline.json",
      shown: "../shared/rules/TM-1/discipline.json",
    },
    { target: "D:\\hone\\package.json", shown: "D:/hone/package.json" },
    { target: "C:\\work\\my repo", shown: "." },
  ])("shows $target as $shown", ({ target, shown }) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownPath = createShownPath({
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
      target,
    });

    expect(shownPath).toBe(shown);
  });

  it.each([
    {
      target: `${STORE_ROOT}\\rules\\CD-15\\README.md`,
      shown: "node_modules/@hailstails/hone/rules/CD-15/README.md",
    },
    { target: `${STORE_ROOT}\\ADOPTING.md`, shown: "node_modules/@hailstails/hone/ADOPTING.md" },
    { target: STORE_ROOT, shown: "node_modules/@hailstails/hone" },
    {
      target: "C:\\work\\my repo\\node_modules\\.pnpm\\eslint@10.0.0\\node_modules\\eslint",
      shown: "node_modules/.pnpm/eslint@10.0.0/node_modules/eslint",
    },
    { target: "C:\\work\\my repo\\disciplines.json", shown: "disciplines.json" },
  ])(
    "shows $target through the repository's link to the running package as $shown",
    ({ target, shown }) => {
      const roots = everyOk({
        entries: [REPO_ROOT, STORE_ROOT] as const,
        resolve: createAbsoluteRoot,
      });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const link = {
        kind: "linked",
        linkRoot: "C:\\work\\my repo\\node_modules\\@hailstails\\hone",
        installRoot,
      } as const;

      const shownPath = createShownPath({ path: WINDOWS, repoRoot, link, target });

      expect(shownPath).toBe(shown);
    },
  );

  it("shows a path into the running package where pnpm put it when the repository has no link to it", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownPath = createShownPath({
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
      target: `${STORE_ROOT}\\ADOPTING.md`,
    });

    expect(shownPath).toBe(
      "node_modules/.pnpm/@hailstails+hone@1.0.0/node_modules/@hailstails/hone/ADOPTING.md",
    );
  });

  it("shows a path with forward slashes when there is no repository folder yet", () => {
    const shownPath = createShownPath({
      path: WINDOWS,
      repoRoot: undefined,
      link: UNLINKED,
      target: "C:\\hone\\package.json",
    });

    expect(shownPath).toBe("C:/hone/package.json");
  });
});

describe("mapTargetToShown", () => {
  it.each([
    { target: "C:\\work\\my repo\\hone.config.json", shown: "hone.config.json" },
    { target: "hone.config.json", shown: "hone.config.json" },
    { target: "team\\rules", shown: "team\\rules" },
  ])("shows $target as $shown", ({ target, shown }) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const shownPath = mapTargetToShown({
      path: WINDOWS,
      repoRoot: repoRoot.value,
      link: UNLINKED,
      target,
    });

    expect(shownPath).toBe(shown);
  });
});
