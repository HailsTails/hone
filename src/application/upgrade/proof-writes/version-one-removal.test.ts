import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort, RelativeLocation } from "../../ports/host/path-port.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import {
  filesStillPresentOf,
  projectionDeclarationsOf,
  removalEffectsOf,
  removalOutcomeOf,
  removedVersionOneFiles,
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

const TEAM_RULE_FOLDER = "/repo/tools/acme/rules/ACME-1";

const TEAM_MECHANISMS_FOLDER = "/repo/tools/acme/mechanisms";

const DECLARATION = "/repo/disciplines.eslint.d.mts";

const SLICE_DECLARATION = "/repo/packages/a/disciplines.eslint.d.mts";

const SLICE = "/repo/packages/a/disciplines.eslint.mjs";

const DIRECT = "/repo/discipline-exceptions/records.json";

const SINGLE = "/repo/discipline-exceptions.json";

const REPOSITORY = "/repo";

const OUTSIDE = "/repo/tools/x.json";

const OTHER_CASE = "/repo/Discipline-Exceptions/file-carve-outs/cd-15.json";

const IN_CARVE_OUT_FOLDER: RelativeLocation = {
  relation: "within-root",
  path: "file-carve-outs/cd-15.json",
};

const IN_AUTHORISED_FOLDER: RelativeLocation = {
  relation: "within-root",
  path: "authorised-locations/cd-15.json",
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

describe("removalEffectsOf", () => {
  it("removes the records files, then tries the folders deepest first, the records folder last of them, then the projection, and the settings file last", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const authorisedFolder = createAbsoluteRoot(AUTHORISED_FOLDER);
    assert(authorisedFolder.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const carveOutFolder = createAbsoluteRoot(CARVE_OUT_FOLDER);
    assert(carveOutFolder.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const path = {
      join: vi
        .fn<PathPort["join"]>()
        .mockReturnValueOnce(carveOutFolder.value)
        .mockReturnValueOnce(authorisedFolder.value),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValueOnce(IN_CARVE_OUT_FOLDER)
        .mockReturnValueOnce(IN_AUTHORISED_FOLDER),
    };

    const effects = removalEffectsOf({
      path,
      removal: createRemoval({
        root: root.value,
        carveOutFile: carveOutFile.value,
        authorisedFile: authorisedFile.value,
        projection: projection.value,
        settings: settings.value,
      }),
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: carveOutFile.value },
      { kind: "remove-file", path: authorisedFile.value },
      { kind: "remove-directory-if-empty", path: authorisedFolder.value },
      { kind: "remove-directory-if-empty", path: carveOutFolder.value },
      { kind: "remove-directory-if-empty", path: root.value },
      { kind: "remove-file", path: projection.value },
      { kind: "remove-file", path: settings.value },
    ]);
  });

  it("tries the folders listed with no records file, deepest first, the records folder last", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const carveOutFolder = createAbsoluteRoot(CARVE_OUT_FOLDER);
    assert(carveOutFolder.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");

    const effects = removalEffectsOf({
      path: { join: vi.fn<PathPort["join"]>(), relative: vi.fn<PathPort["relative"]>() },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [],
        recordsFolders: [root.value, carveOutFolder.value],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-directory-if-empty", path: carveOutFolder.value },
      { kind: "remove-directory-if-empty", path: root.value },
      { kind: "remove-file", path: projection.value },
      { kind: "remove-file", path: settings.value },
    ]);
  });

  it("tries only the records folder for a records file directly under it", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const direct = createAbsoluteRoot(DIRECT);
    assert(direct.outcome === "ok");
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "records.json" }),
    };

    const effects = removalEffectsOf({
      path,
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [direct.value],
        projections: [],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: direct.value },
      { kind: "remove-directory-if-empty", path: root.value },
      { kind: "remove-file", path: settings.value },
    ]);
  });

  it("tries no folder for a records file at the repository root, since the root is not a records folder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const single = createAbsoluteRoot(SINGLE);
    assert(single.outcome === "ok");
    const repository = createAbsoluteRoot(REPOSITORY);
    assert(repository.outcome === "ok");
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "discipline-exceptions.json" }),
    };

    const effects = removalEffectsOf({
      path,
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [single.value],
        recordsRoot: { kind: "repository", path: repository.value },
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: single.value },
      { kind: "remove-file", path: projection.value },
      { kind: "remove-file", path: settings.value },
    ]);
  });

  it("removes every projection, then each declaration file, after the records and before the settings file", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const declaration = createAbsoluteRoot(DECLARATION);
    assert(declaration.outcome === "ok");
    const slice = createAbsoluteRoot(SLICE);
    assert(slice.outcome === "ok");

    const effects = removalEffectsOf({
      path: { join: vi.fn<PathPort["join"]>(), relative: vi.fn<PathPort["relative"]>() },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [],
        projections: [projection.value, slice.value],
        declarations: [declaration.value],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: projection.value },
      { kind: "remove-file", path: slice.value },
      { kind: "remove-file", path: declaration.value },
      { kind: "remove-file", path: settings.value },
    ]);
  });

  it("removes a records file given with backslashes under a Windows records folder, and tries its folder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const windowsRoot = createAbsoluteRoot("C:\\repo\\discipline-exceptions");
    assert(windowsRoot.outcome === "ok");
    const folderPath = createRepoPath("file-carve-outs");
    assert(folderPath.outcome === "ok");
    const filePath = createRepoPath("file-carve-outs/cd-15.json");
    assert(filePath.outcome === "ok");
    const windowsFolder = createAbsolutePath({ root: windowsRoot.value, file: folderPath.value });
    const windowsFile = createAbsolutePath({ root: windowsRoot.value, file: filePath.value });
    const path = {
      join: vi.fn<PathPort["join"]>().mockReturnValueOnce(windowsFolder),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValueOnce({ relation: "within-root", path: "file-carve-outs\\cd-15.json" }),
    };

    const effects = removalEffectsOf({
      path,
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [windowsFile],
        recordsRoot: { kind: "folder", path: windowsRoot.value },
        projections: [],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: windowsFile },
      { kind: "remove-directory-if-empty", path: windowsFolder },
      { kind: "remove-directory-if-empty", path: windowsRoot.value },
      { kind: "remove-file", path: settings.value },
    ]);
  });

  it("removes a team rule set's version 1 files after the settings file, then tries each listed folder in the order given", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const teamRule = createAbsoluteRoot(TEAM_RULE);
    assert(teamRule.outcome === "ok");
    const teamModule = createAbsoluteRoot(TEAM_MODULE);
    assert(teamModule.outcome === "ok");
    const teamRuleFolder = createAbsoluteRoot(TEAM_RULE_FOLDER);
    assert(teamRuleFolder.outcome === "ok");
    const teamMechanismsFolder = createAbsoluteRoot(TEAM_MECHANISMS_FOLDER);
    assert(teamMechanismsFolder.outcome === "ok");

    const effects = removalEffectsOf({
      path: { join: vi.fn<PathPort["join"]>(), relative: vi.fn<PathPort["relative"]>() },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [],
        ruleSetFiles: [teamRule.value, teamModule.value],
        ruleSetFolders: [teamRuleFolder.value, teamMechanismsFolder.value],
      },
    });

    expect(effects).toEqual([
      { kind: "remove-file", path: projection.value },
      { kind: "remove-file", path: settings.value },
      { kind: "remove-file", path: teamRule.value },
      { kind: "remove-file", path: teamModule.value },
      { kind: "remove-directory-if-empty", path: teamRuleFolder.value },
      { kind: "remove-directory-if-empty", path: teamMechanismsFolder.value },
    ]);
  });
});

describe("removalOutcomeOf", () => {
  it("names each file and folder it removed, leaving out a folder it kept", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const carveOutFolder = createAbsoluteRoot(CARVE_OUT_FOLDER);
    assert(carveOutFolder.outcome === "ok");

    const outcome = removalOutcomeOf({
      applied: {
        outcome: "all-applied",
        settled: [
          {
            effect: { kind: "remove-file", path: carveOutFile.value },
            outcome: "applied",
          },
          {
            effect: { kind: "remove-directory-if-empty", path: carveOutFolder.value },
            outcome: "kept",
          },
          { effect: { kind: "remove-directory-if-empty", path: root.value }, outcome: "applied" },
        ],
      },
    });

    expect(outcome).toEqual({
      outcome: "ok",
      value: { files: [carveOutFile.value], folders: [root.value] },
    });
  });

  it("names the effect it stopped at, with its own detail, and what it had removed before it", () => {
    const authorisedFolder = createAbsoluteRoot(AUTHORISED_FOLDER);
    assert(authorisedFolder.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");

    const outcome = removalOutcomeOf({
      applied: {
        outcome: "stopped",
        settled: [
          {
            effect: { kind: "remove-file", path: carveOutFile.value },
            outcome: "applied",
          },
        ],
        stopped: {
          effect: { kind: "remove-directory-if-empty", path: authorisedFolder.value },
          outcome: "failed",
          detail: "EACCES",
        },
      },
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: authorisedFolder.value,
        detail: "EACCES",
        removed: { files: [carveOutFile.value], folders: [] },
      },
    });
  });
});

describe("removedVersionOneFiles", () => {
  it("applies the removal and names what it removed", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const direct = createAbsoluteRoot(DIRECT);
    assert(direct.outcome === "ok");
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce({
      outcome: "all-applied",
      settled: [
        { effect: { kind: "remove-file", path: direct.value }, outcome: "applied" },
        { effect: { kind: "remove-directory-if-empty", path: root.value }, outcome: "applied" },
        { effect: { kind: "remove-file", path: settings.value }, outcome: "applied" },
      ],
    });
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "records.json" }),
    };

    const removed = removedVersionOneFiles({
      path,
      effects: { apply },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [direct.value],
        projections: [],
      },
    });

    expect(removed).toEqual({
      outcome: "ok",
      value: { files: [direct.value, settings.value], folders: [root.value] },
    });
    expect(apply.mock.calls).toEqual([
      [
        {
          effects: [
            { kind: "remove-file", path: direct.value },
            { kind: "remove-directory-if-empty", path: root.value },
            { kind: "remove-file", path: settings.value },
          ],
        },
      ],
    ]);
  });

  it("refuses, before removing anything, a records file that is not under the records folder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const outside = createAbsoluteRoot(OUTSIDE);
    assert(outside.outcome === "ok");
    const apply = vi.fn<ProofEffects["apply"]>();
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValueOnce(IN_CARVE_OUT_FOLDER)
        .mockReturnValueOnce({ relation: "within-root", path: "../tools/x.json" }),
    };

    const removed = removedVersionOneFiles({
      path,
      effects: { apply },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [carveOutFile.value, outside.value],
      },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "records-file-outside-root", path: outside.value, root: root.value },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses a records file whose path differs from the records folder's only in case", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const otherCase = createAbsoluteRoot(OTHER_CASE);
    assert(otherCase.outcome === "ok");
    const apply = vi.fn<ProofEffects["apply"]>();
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi.fn<PathPort["relative"]>().mockReturnValue({
        relation: "within-root",
        path: "../Discipline-Exceptions/file-carve-outs/cd-15.json",
      }),
    };

    const removed = removedVersionOneFiles({
      path,
      effects: { apply },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [otherCase.value],
      },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "records-file-outside-root", path: otherCase.value, root: root.value },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses the records folder itself listed as a records file", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const apply = vi.fn<ProofEffects["apply"]>();
    const path = {
      join: vi.fn<PathPort["join"]>(),
      relative: vi
        .fn<PathPort["relative"]>()
        .mockReturnValue({ relation: "within-root", path: "" }),
    };

    const removed = removedVersionOneFiles({
      path,
      effects: { apply },
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [root.value],
      },
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: { kind: "records-file-outside-root", path: root.value, root: root.value },
    });
    expect(apply).not.toHaveBeenCalled();
  });
});

describe("projectionDeclarationsOf", () => {
  it("names the declaration file beside each projection that has one, and skips those that do not", () => {
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const declaration = createAbsoluteRoot(DECLARATION);
    assert(declaration.outcome === "ok");
    const sliceDeclaration = createAbsoluteRoot(SLICE_DECLARATION);
    assert(sliceDeclaration.outcome === "ok");
    const slice = createAbsoluteRoot(SLICE);
    assert(slice.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");

    const declarations = projectionDeclarationsOf({
      projections: [projection.value, slice.value],
      fileText: { exists },
    });

    expect(declarations).toEqual([declaration.value]);
    expect(exists.mock.calls).toEqual([
      [{ path: declaration.value }],
      [{ path: sliceDeclaration.value }],
    ]);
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
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const declaration = createAbsoluteRoot(DECLARATION);
    assert(declaration.outcome === "ok");

    const stillPresent = filesStillPresentOf({
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [],
        declarations: [declaration.value],
      },
      failure: {
        kind: "unremovable",
        path: declaration.value,
        detail: "EBUSY",
        removed: { files: [projection.value], folders: [] },
      },
    });

    expect(stillPresent).toEqual([declaration.value, settings.value]);
  });

  it("names a team rule set file the removal stopped before", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const carveOutFile = createAbsoluteRoot(CARVE_OUT_FILE);
    assert(carveOutFile.outcome === "ok");
    const authorisedFile = createAbsoluteRoot(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const projection = createAbsoluteRoot(PROJECTION);
    assert(projection.outcome === "ok");
    const settings = createAbsoluteRoot(SETTINGS);
    assert(settings.outcome === "ok");
    const teamRule = createAbsoluteRoot(TEAM_RULE);
    assert(teamRule.outcome === "ok");
    const teamModule = createAbsoluteRoot(TEAM_MODULE);
    assert(teamModule.outcome === "ok");

    const stillPresent = filesStillPresentOf({
      removal: {
        ...createRemoval({
          root: root.value,
          carveOutFile: carveOutFile.value,
          authorisedFile: authorisedFile.value,
          projection: projection.value,
          settings: settings.value,
        }),
        recordsFiles: [],
        ruleSetFiles: [teamRule.value, teamModule.value],
      },
      failure: {
        kind: "unremovable",
        path: teamModule.value,
        detail: "EBUSY",
        removed: { files: [projection.value, settings.value, teamRule.value], folders: [] },
      },
    });

    expect(stillPresent).toEqual([teamModule.value]);
  });
});
