import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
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
    const built = everyOk({
      entries: [
        ROOT,
        AUTHORISED_FOLDER,
        CARVE_OUT_FILE,
        CARVE_OUT_FOLDER,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [
      root,
      authorisedFolder,
      carveOutFile,
      carveOutFolder,
      authorisedFile,
      projection,
      settings,
    ] = built.value;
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
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        CARVE_OUT_FOLDER,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, carveOutFolder, authorisedFile, projection, settings] = built.value;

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
    const built = everyOk({
      entries: [ROOT, CARVE_OUT_FILE, AUTHORISED_FILE, PROJECTION, SETTINGS, DIRECT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, direct] = built.value;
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
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
        "/repo/discipline-exceptions.json",
        "/repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, single, repository] =
      built.value;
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
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
        DECLARATION,
        SLICE,
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, declaration, slice] =
      built.value;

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
    const built = everyOk({
      entries: [ROOT, CARVE_OUT_FILE, AUTHORISED_FILE, PROJECTION, SETTINGS] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings] = built.value;
    const windowsRoot = createAbsoluteRoot("C:\\repo\\discipline-exceptions");
    assert(windowsRoot.outcome === "ok");
    const windowsPaths = everyOk({
      entries: ["file-carve-outs", "file-carve-outs/cd-15.json"] as const,
      resolve: createRepoPath,
    });
    assert(windowsPaths.outcome === "ok");
    const [folderPath, filePath] = windowsPaths.value;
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
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
        TEAM_RULE,
        TEAM_MODULE,
        "/repo/tools/acme/rules/ACME-1",
        "/repo/tools/acme/mechanisms",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [
      root,
      carveOutFile,
      authorisedFile,
      projection,
      settings,
      teamRule,
      teamModule,
      teamRuleFolder,
      teamMechanismsFolder,
    ] = built.value;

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
    const built = everyOk({
      entries: [ROOT, CARVE_OUT_FILE, CARVE_OUT_FOLDER] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, carveOutFolder] = built.value;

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
    const built = everyOk({
      entries: [AUTHORISED_FOLDER, CARVE_OUT_FILE] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [authorisedFolder, carveOutFile] = built.value;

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
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: authorisedFolder,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        removed: { files: [carveOutFile], folders: [] },
      },
    });
  });
});

describe("removeVersionOneFiles", () => {
  it("applies the removal and names what it removed", () => {
    const built = everyOk({
      entries: [ROOT, CARVE_OUT_FILE, AUTHORISED_FILE, PROJECTION, SETTINGS, DIRECT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, direct] = built.value;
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
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
        "/repo/tools/x.json",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, outside] = built.value;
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
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
        "/repo/Discipline-Exceptions/file-carve-outs/cd-15.json",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, otherCase] = built.value;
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
    const built = everyOk({
      entries: [ROOT, CARVE_OUT_FILE, AUTHORISED_FILE, PROJECTION, SETTINGS] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings] = built.value;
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
    const built = everyOk({
      entries: [
        PROJECTION,
        DECLARATION,
        "/repo/packages/a/disciplines.eslint.d.mts",
        SLICE,
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [projection, declaration, sliceDeclaration, slice] = built.value;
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
    const built = everyOk({
      entries: [ROOT, CARVE_OUT_FILE, AUTHORISED_FILE, PROJECTION, SETTINGS, DECLARATION] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, declaration] = built.value;

    const stillPresent = filesStillPresentOf({
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        declarations: [declaration],
      },
      failure: {
        kind: "unremovable",
        path: declaration,
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        removed: { files: [projection], folders: [] },
      },
    });

    expect(stillPresent).toEqual([declaration, settings]);
  });

  it("names a team rule set file the removal stopped before", () => {
    const built = everyOk({
      entries: [
        ROOT,
        CARVE_OUT_FILE,
        AUTHORISED_FILE,
        PROJECTION,
        SETTINGS,
        TEAM_RULE,
        TEAM_MODULE,
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(built.outcome === "ok");
    const [root, carveOutFile, authorisedFile, projection, settings, teamRule, teamModule] =
      built.value;

    const stillPresent = filesStillPresentOf({
      removal: {
        ...createRemoval({ root, carveOutFile, authorisedFile, projection, settings }),
        recordsFiles: [],
        ruleSetFiles: [teamRule, teamModule],
      },
      failure: {
        kind: "unremovable",
        path: teamModule,
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        removed: { files: [projection, settings, teamRule], folders: [] },
      },
    });

    expect(stillPresent).toEqual([teamModule]);
  });
});
