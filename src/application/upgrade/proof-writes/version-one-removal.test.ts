import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort, RelativeLocation } from "../../ports/host/path-port.ts";
import type { RemovalEffects } from "../../ports/upgrade/proof-effect.ts";
import {
  filesStillPresentOf,
  projectionDeclarationsOf,
  createRemovalEffects,
  mapAppliedToRemoval,
  removeVersionOneFiles,
  type VersionOneRemoval,
} from "./version-one-removal.ts";

const ROOT = "/repo/discipline-exceptions";

const AUTHORISED_FOLDER = "/repo/discipline-exceptions/authorised-locations";

const CARVE_OUT_FILE = "/repo/discipline-exceptions/file-carve-outs/cd-15.json";

const CARVE_OUT_FOLDER = "/repo/discipline-exceptions/file-carve-outs";

const AUTHORISED_FILE = "/repo/discipline-exceptions/authorised-locations/cd-15.json";

const PROJECTION = "/repo/disciplines.eslint.mjs";

const SETTINGS = "/repo/disciplines.json";

const TEAM_RULE = "/repo/tools/acme/rules/ACME-1/discipline.json";

const TEAM_MODULE = "/repo/tools/acme/mechanisms/audit/ACME-1/scratch.ts";

const DECLARATION = "/repo/disciplines.eslint.d.mts";

const SLICE = "/repo/packages/a/disciplines.eslint.mjs";

const DIRECT = "/repo/discipline-exceptions/records.json";

const IN_CARVE_OUT_FOLDER: RelativeLocation = {
  relation: "within-root",
  path: "file-carve-outs/cd-15.json",
};

const createRemoval = (paths: {
  readonly root: AbsolutePath;
  readonly carveOutFile: AbsolutePath;
  readonly authorisedFile: AbsolutePath;
  readonly projection: AbsolutePath;
  readonly settings: AbsolutePath;
}): VersionOneRemoval => ({
  recordsFiles: [paths.carveOutFile, paths.authorisedFile],
  recordsFolders: [],
  recordsRoot: { kind: "folder", path: paths.root },
  projections: [paths.projection],
  declarations: [],
  settings: paths.settings,
  ruleSetFiles: [],
  ruleSetFolders: [],
});

describe("createRemovalEffects", () => {
  it("removes the records files, then tries the folders deepest first, the records folder last of them, then the projection, and the settings file last", () => {
    const roots = {
      root: ROOT,
      authorisedFolder: AUTHORISED_FOLDER,
      carveOutFile: CARVE_OUT_FILE,
      carveOutFolder: CARVE_OUT_FOLDER,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
    };
    assert(areAbsolutePaths(roots));
    const {
      root,
      authorisedFolder,
      carveOutFile,
      carveOutFolder,
      authorisedFile,
      projection,
      settings,
    } = roots;
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(carveOutFolder)
        .mockReturnValueOnce(authorisedFolder),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValueOnce(IN_CARVE_OUT_FOLDER)
        .mockReturnValueOnce({ relation: "within-root", path: "authorised-locations/cd-15.json" }),
    };

    const effects = createRemovalEffects({
      path,
      removal: createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: carveOutFile },
      { kind: "remove-file", path: authorisedFile },
      { kind: "remove-directory-if-empty", path: authorisedFolder },
      { kind: "remove-directory-if-empty", path: carveOutFolder },
      { kind: "remove-directory-if-empty", path: root },
      { kind: "remove-file", path: projection },
      { kind: "remove-file", path: settings },
    ]);
  });

  it("tries the folders listed with no records file, deepest first, the records folder last", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      carveOutFolder: CARVE_OUT_FOLDER,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, carveOutFolder, authorisedFile, projection, settings } = roots;

    const effects = createRemovalEffects({
      path: { join: vi.fn<PathPort["join"]>(), relative: vi.fn<PathPort["relative"]>() },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        recordsFolders: [root, carveOutFolder],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-directory-if-empty", path: carveOutFolder },
      { kind: "remove-directory-if-empty", path: root },
      { kind: "remove-file", path: projection },
      { kind: "remove-file", path: settings },
    ]);
  });

  it("tries only the records folder for a records file directly under it", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      direct: DIRECT,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, direct } = roots;
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "records.json" }),
    };

    const effects = createRemovalEffects({
      path,
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [direct],
        projections: [],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: direct },
      { kind: "remove-directory-if-empty", path: root },
      { kind: "remove-file", path: settings },
    ]);
  });

  it("tries no folder for a records file at the repository root, since the root is not a records folder", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      single: "/repo/discipline-exceptions.json",
      repository: "/repo",
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, single, repository } = roots;
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "discipline-exceptions.json" }),
    };

    const effects = createRemovalEffects({
      path,
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [single],
        recordsRoot: { kind: "repository", path: repository },
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: single },
      { kind: "remove-file", path: projection },
      { kind: "remove-file", path: settings },
    ]);
  });

  it("removes every projection, then each declaration file, after the records and before the settings file", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      declaration: DECLARATION,
      slice: SLICE,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, declaration, slice } = roots;

    const effects = createRemovalEffects({
      path: { join: vi.fn<PathPort["join"]>(), relative: vi.fn<PathPort["relative"]>() },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        projections: [projection, slice],
        declarations: [declaration],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: projection },
      { kind: "remove-file", path: slice },
      { kind: "remove-file", path: declaration },
      { kind: "remove-file", path: settings },
    ]);
  });

  it("removes a records file given with backslashes under a Windows records folder, and tries its folder", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings } = roots;
    const windowsRoot = createAbsoluteRoot("C:\\repo\\discipline-exceptions");
    assert(windowsRoot.outcome === "ok");
    const windowsPaths = { folderPath: "file-carve-outs", filePath: "file-carve-outs/cd-15.json" };
    assert(areRepoPaths(windowsPaths));
    const { folderPath, filePath } = windowsPaths;
    const windowsFolder = createAbsolutePath({ root: windowsRoot.value, file: folderPath });
    const windowsFile = createAbsolutePath({ root: windowsRoot.value, file: filePath });
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValueOnce(windowsFolder),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValueOnce({ relation: "within-root", path: "file-carve-outs\\cd-15.json" }),
    };

    const effects = createRemovalEffects({
      path,
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [windowsFile],
        recordsRoot: { kind: "folder", path: windowsRoot.value },
        projections: [],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: windowsFile },
      { kind: "remove-directory-if-empty", path: windowsFolder },
      { kind: "remove-directory-if-empty", path: windowsRoot.value },
      { kind: "remove-file", path: settings },
    ]);
  });

  it("removes a team rule set's version 1 files after the settings file, then tries each listed folder in the order given", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      teamRule: TEAM_RULE,
      teamModule: TEAM_MODULE,
      teamRuleFolder: "/repo/tools/acme/rules/ACME-1",
      teamMechanismsFolder: "/repo/tools/acme/mechanisms",
    };
    assert(areAbsolutePaths(roots));
    const {
      root,
      carveOutFile,
      authorisedFile,
      projection,
      settings,
      teamRule,
      teamModule,
      teamRuleFolder,
      teamMechanismsFolder,
    } = roots;

    const effects = createRemovalEffects({
      path: { join: vi.fn<PathPort["join"]>(), relative: vi.fn<PathPort["relative"]>() },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        ruleSetFiles: [teamRule, teamModule],
        ruleSetFolders: [teamRuleFolder, teamMechanismsFolder],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: projection },
      { kind: "remove-file", path: settings },
      { kind: "remove-file", path: teamRule },
      { kind: "remove-file", path: teamModule },
      { kind: "remove-directory-if-empty", path: teamRuleFolder },
      { kind: "remove-directory-if-empty", path: teamMechanismsFolder },
    ]);
  });
});

describe("mapAppliedToRemoval", () => {
  it("names each file and folder it removed, leaving out a folder it kept", () => {
    const roots = { root: ROOT, carveOutFile: CARVE_OUT_FILE, carveOutFolder: CARVE_OUT_FOLDER };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, carveOutFolder } = roots;

    const outcome = mapAppliedToRemoval({
      applied: {
        outcome: "all-applied",
        settled: [
          {
            effect: { kind: "remove-file", path: carveOutFile },
            outcome: "applied",
          },
          {
            effect: { kind: "remove-directory-if-empty", path: carveOutFolder },
            outcome: "kept",
          },
          { effect: { kind: "remove-directory-if-empty", path: root }, outcome: "applied" },
        ],
      },
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: { files: [carveOutFile], folders: [root] },
    });
  });

  it("names the effect it stopped at, with its own detail, and what it had removed before it", () => {
    const roots = { authorisedFolder: AUTHORISED_FOLDER, carveOutFile: CARVE_OUT_FILE };
    assert(areAbsolutePaths(roots));
    const { authorisedFolder, carveOutFile } = roots;

    const outcome = mapAppliedToRemoval({
      applied: {
        outcome: "stopped",
        settled: [
          {
            effect: { kind: "remove-file", path: carveOutFile },
            outcome: "applied",
          },
        ],
        stopped: {
          effect: { kind: "remove-directory-if-empty", path: authorisedFolder },
          outcome: "failed",
          detail: "EACCES",
        },
      },
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: authorisedFolder,
        detail: "EACCES",
        removed: { files: [carveOutFile], folders: [] },
      },
    });
  });
});

describe("removeVersionOneFiles", () => {
  it("applies the removal and names what it removed", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      direct: DIRECT,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, direct } = roots;
    const remove = vi.fn<RemovalEffects["remove"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [
        { effect: { kind: "remove-file", path: direct }, outcome: "applied" },
        { effect: { kind: "remove-directory-if-empty", path: root }, outcome: "applied" },
        { effect: { kind: "remove-file", path: settings }, outcome: "applied" },
      ],
    });
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "records.json" }),
    };

    const removed = removeVersionOneFiles({
      path,
      effects: { remove },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [direct],
        projections: [],
      },
    });

    expect(removed).toEqual({
      outcome: "ok",
      value: { files: [direct, settings], folders: [root] },
    });
    expect(remove.mock.calls).toEqual([
      [
        {
          effects: [
            { kind: "remove-file", path: direct },
            { kind: "remove-directory-if-empty", path: root },
            { kind: "remove-file", path: settings },
          ],
        },
      ],
    ]);
  });

  it("refuses, before removing anything, a records file that is not under the records folder", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      outside: "/repo/tools/x.json",
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, outside } = roots;
    const remove = vi.fn<RemovalEffects["remove"]>();
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValueOnce(IN_CARVE_OUT_FOLDER)
        .mockReturnValueOnce({ relation: "within-root", path: "../tools/x.json" }),
    };

    const removed = removeVersionOneFiles({
      path,
      effects: { remove },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [carveOutFile, outside],
      },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "records-file-outside-root", path: outside, root: root },
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("refuses a records file whose path differs from the records folder's only in case", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      otherCase: "/repo/Discipline-Exceptions/file-carve-outs/cd-15.json",
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, otherCase } = roots;
    const remove = vi.fn<RemovalEffects["remove"]>();
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi.fn<PathPort["relative"]>().mockReturnValue({
        relation: "within-root",
        path: "../Discipline-Exceptions/file-carve-outs/cd-15.json",
      }),
    };

    const removed = removeVersionOneFiles({
      path,
      effects: { remove },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [otherCase],
      },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "records-file-outside-root", path: otherCase, root: root },
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("refuses the records folder itself listed as a records file", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings } = roots;
    const remove = vi.fn<RemovalEffects["remove"]>();
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "" }),
    };

    const removed = removeVersionOneFiles({
      path,
      effects: { remove },
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [root],
      },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "records-file-outside-root", path: root, root: root },
    });
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("projectionDeclarationsOf", () => {
  it("names the declaration file beside each projection that has one, and skips those that do not", () => {
    const roots = {
      projection: PROJECTION,
      declaration: DECLARATION,
      sliceDeclaration: "/repo/packages/a/disciplines.eslint.d.mts",
      slice: SLICE,
    };
    assert(areAbsolutePaths(roots));
    const { projection, declaration, sliceDeclaration, slice } = roots;
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");

    const declarations = projectionDeclarationsOf({
      projections: [projection, slice],
      fileText: { exists },
    });

    expect(declarations).toEqual([declaration]);
    expect(exists.mock.calls).toEqual([[{ path: declaration }], [{ path: sliceDeclaration }]]);
  });

  it("looks for no declaration beside a projection that is not an .mjs module", () => {
    const js = createAbsoluteRoot("/repo/disciplines.eslint.js");
    assert(js.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");

    const declarations = projectionDeclarationsOf({
      projections: [js.value],
      fileText: { exists },
    });

    expect(declarations).toEqual([]);
    expect(exists).not.toHaveBeenCalled();
  });
});

describe("filesStillPresentOf", () => {
  it("names a declaration file the removal stopped before", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      declaration: DECLARATION,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, declaration } = roots;

    const stillPresent = filesStillPresentOf({
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        declarations: [declaration],
      },
      failure: {
        kind: "unremovable",
        path: declaration,
        detail: "EBUSY",
        removed: { files: [projection], folders: [] },
      },
    });

    expect(stillPresent).toEqual([declaration, settings]);
  });

  it("names a team rule set file the removal stopped before", () => {
    const roots = {
      root: ROOT,
      carveOutFile: CARVE_OUT_FILE,
      authorisedFile: AUTHORISED_FILE,
      projection: PROJECTION,
      settings: SETTINGS,
      teamRule: TEAM_RULE,
      teamModule: TEAM_MODULE,
    };
    assert(areAbsolutePaths(roots));
    const { root, carveOutFile, authorisedFile, projection, settings, teamRule, teamModule } =
      roots;

    const stillPresent = filesStillPresentOf({
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        ruleSetFiles: [teamRule, teamModule],
      },
      failure: {
        kind: "unremovable",
        path: teamModule,
        detail: "EBUSY",
        removed: { files: [projection, settings, teamRule], folders: [] },
      },
    });

    expect(stillPresent).toEqual([teamModule]);
  });
});
