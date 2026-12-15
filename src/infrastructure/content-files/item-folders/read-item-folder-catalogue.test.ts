import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createPathPort } from "../../node/path-port.ts";
import type { ReadCheckForms } from "./item-document.ts";
import {
  type BesideItemFolder,
  createItemFolderCatalogueRepository,
} from "./read-item-folder-catalogue.ts";

const ROOT = "/content";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => ROOT });

const CLOCK_SOURCES_FACTS_PATH =
  "/content/typescript/symptoms/date-used-directly/clock-sources.json";

const DATE_CALL_FORMS = { outcome: "ok", value: ["a-date-call"] } as const;

const CLOCK_SOURCES_NAMES = { symptom: "date-used-directly", check: "clock-sources" };

const createBeside = (request: { readonly clockSources: ClauseAddress }): BesideItemFolder => ({
  clauses: [
    { clause: request.clockSources, sight: { kind: "one-symptom", symptom: "date-used-directly" } },
  ],
  clauseOfCheck: new Map([["date-used-directly#clock-sources", request.clockSources]]),
  readCheckForms: vi.fn<ReadCheckForms>().mockReturnValue(DATE_CALL_FORMS),
  formatsOfToday: { "authorised-location": "authorised-location" },
});

const NOTHING_BESIDE: BesideItemFolder = {
  clauses: [],
  clauseOfCheck: new Map(),
  readCheckForms: () => ({ outcome: "ok", value: [] }),
  formatsOfToday: {},
};

const DOES_ONE_JOB_PAGE = "# Does one job\n";

const DOES_ONE_JOB_FACTS =
  '{ "standing": "accepted", "owes": [{ "rule": "written-out-answers" }] }';

const TESTS_ARE_OURS_PAGE = "# Tests are ours\n\nWhy tests are ours, which the tool never reads.\n";

const TESTS_ARE_OURS_FACTS = "{}";

const AUTHORISED_LOCATION_PAGE = "# Authorised location\n";

const AUTHORISED_LOCATION_FACTS = '{ "phrase": "an authorised location" }';

const DEBT_PAGE = "# Debt\n";

const DEBT_FACTS = '{ "phrase": "debt" }';

const WRITTEN_OUT_ANSWERS_PAGE = "# Written-out answers\n";

const WRITTEN_OUT_ANSWERS_FACTS = '{ "principle": "tests-are-ours", "standing": "accepted" }';

const WORLD_VALUES_PAGE = "# World values through a port\n";

const WORLD_VALUES_FACTS =
  '{ "serves": [{ "rule": "written-out-answers" }], "standing": "accepted", "reason": { "text": "the world is passed in", "standing": "accepted" } }';

const DATE_USED_DIRECTLY_PAGE = "# Date used directly\n";

const DATE_USED_DIRECTLY_FACTS =
  '{ "group": "The outside world reached directly", "seen": "Any use of Date.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "rule": "written-out-answers" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": ["world-values-through-a-port"], "correctUses": [{ "situation": "correct use", "kind": "debt" }] }';

const CLOCK_SOURCES_CHECK_PAGE = "# Clock sources\n";

const CLOCK_SOURCES_CHECK_FACTS = "{}";

const fileTextReading = (read: FileTextPort["read"]): FileTextPort => ({
  read,
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

const FULL_LISTING = vi
  .fn<DirectoryPort["list"]>()
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "README.md", kind: "file" },
      { name: "cases", kind: "directory" },
      { name: "principles", kind: "directory" },
      { name: "record-kinds", kind: "directory" },
      { name: "rules", kind: "directory" },
      { name: "typescript", kind: "directory" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "does-one-job.json", kind: "file" },
      { name: "does-one-job.md", kind: "file" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "tests-are-ours.json", kind: "file" },
      { name: "tests-are-ours.md", kind: "file" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "authorised-location.json", kind: "file" },
      { name: "authorised-location.md", kind: "file" },
      { name: "debt.json", kind: "file" },
      { name: "debt.md", kind: "file" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "written-out-answers.json", kind: "file" },
      { name: "written-out-answers.md", kind: "file" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "checks.md", kind: "file" },
      { name: "recipes", kind: "directory" },
      { name: "symptoms", kind: "directory" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "world-values-through-a-port.json", kind: "file" },
      { name: "world-values-through-a-port.md", kind: "file" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "date-used-directly", kind: "directory" },
      { name: "date-used-directly.json", kind: "file" },
      { name: "date-used-directly.md", kind: "file" },
    ],
  })
  .mockReturnValueOnce({
    outcome: "ok",
    value: [
      { name: "clock-sources.json", kind: "file" },
      { name: "clock-sources.md", kind: "file" },
    ],
  });

const createAssembledContent = (request: { readonly clockSources: ClauseAddress }) => ({
  principles: [
    {
      name: "tests-are-ours",
      sourceFile: "/content/principles/tests-are-ours.md",
      title: "Tests are ours",
    },
  ],
  rules: [
    {
      name: "written-out-answers",
      sourceFile: "/content/rules/written-out-answers.md",
      title: "Written-out answers",
      principle: { name: "tests-are-ours" },
      standing: "accepted",
    },
  ],
  cases: [
    { name: "does-one-job", sourceFile: "/content/cases/does-one-job.md", title: "Does one job" },
  ],
  recipes: [
    {
      name: "world-values-through-a-port",
      sourceFile: "/content/typescript/recipes/world-values-through-a-port.md",
      title: "World values through a port",
    },
  ],
  recordKinds: [
    { name: "authorised-location", todaysFormat: "authorised-location" },
    { name: "debt", todaysFormat: "none-yet" },
  ],
  symptoms: [
    {
      ruleSet: { name: "acme" },
      name: "date-used-directly",
      sourceFile: "/content/typescript/symptoms/date-used-directly.md",
      title: "Date used directly",
      recipes: [{ name: "world-values-through-a-port" }],
    },
  ],
  checks: [
    {
      name: "clock-sources",
      symptom: { ruleSet: { name: "acme" }, name: "date-used-directly" },
      page: "/content/typescript/symptoms/date-used-directly/clock-sources.md",
      clause: request.clockSources,
      forms: ["a-date-call"],
    },
  ],
});

describe("createItemFolderCatalogueRepository", () => {
  it("assembles a catalogue from the item files under its kind folders, each named by its file, titled by its heading and owned by the rule set it reads for, with each principle, rule, case, symptom, recipe and check placed by its file under the source prefix, reading no other file", () => {
    const clockSources = createClauseAddress("XX-1#clock-sources");
    assert(clockSources.outcome === "ok");
    const beside = createBeside({ clockSources: clockSources.value });
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const fileText = fileTextReading(
      vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: DOES_ONE_JOB_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: DOES_ONE_JOB_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: TESTS_ARE_OURS_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: TESTS_ARE_OURS_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: AUTHORISED_LOCATION_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: DEBT_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: DEBT_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: WORLD_VALUES_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: WORLD_VALUES_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: DATE_USED_DIRECTLY_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: DATE_USED_DIRECTLY_FACTS })
        .mockReturnValueOnce({ outcome: "ok", value: CLOCK_SOURCES_CHECK_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: CLOCK_SOURCES_CHECK_FACTS }),
    );
    const directory: DirectoryPort = {
      list: FULL_LISTING,
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: { name: acmeRuleSet.value },
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside,
    }).read({});

    expect(holding).toMatchObject({
      outcome: "ok",
      value: {
        held: "catalogue",
        content: createAssembledContent({ clockSources: clockSources.value }),
      },
    });
    expect(fileText.read).toHaveBeenNthCalledWith(1, { path: "/content/cases/does-one-job.md" });
    expect(fileText.read).toHaveBeenNthCalledWith(2, { path: "/content/cases/does-one-job.json" });
    expect(fileText.read).toHaveBeenNthCalledWith(16, { path: CLOCK_SOURCES_FACTS_PATH });
    expect(fileText.read).toHaveBeenCalledTimes(16);
    expect(beside.readCheckForms).toHaveBeenCalledExactlyOnceWith(CLOCK_SOURCES_NAMES);
  });

  it("holds none when the root holds no item, leaving whether the root is there to its caller", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const fileText = fileTextReading(vi.fn<FileTextPort["read"]>());
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "SPIRIT.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "ok",
      value: { held: "none" },
    });
    expect(fileText.exists).not.toHaveBeenCalled();
  });

  it("fails naming the folder it could not list", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "directory-unreadable", path: root.value, detail: "EACCES" },
      }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(vi.fn<FileTextPort["read"]>()),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/content", detail: "EACCES" },
    });
  });

  it("fails naming a file inside a kind folder that sits where no item is kept", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "symptoms", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "a", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "b", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "c.md", kind: "file" }] }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(vi.fn<FileTextPort["read"]>()),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/typescript/symptoms/a/b/c.md",
        detail: "sits where no kind of item is kept",
      },
    });
  });

  it("fails naming a page with no facts file beside it, reading only the page", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "principles", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "tests-are-ours.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText = fileTextReading(
      vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Tests are ours\n\nOnly prose.\n" }),
    );

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/principles/tests-are-ours.md",
        detail: "has no tests-are-ours.json beside it to hold its facts",
      },
    });
    expect(fileText.read).toHaveBeenCalledTimes(1);
  });

  it("fails naming a page that still holds its facts as a fenced json block, for the upgrade to move", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "principles", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "tests-are-ours.md", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText = fileTextReading(
      vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Tests are ours\n\n```json\n{}\n```\n" }),
    );

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "item-facts-in-page",
        path: "/content/principles/tests-are-ours.md",
      },
    });
  });

  it("fails naming a facts file with no page beside it, reading no file", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "principles", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "tests-are-ours.json", kind: "file" }],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText = fileTextReading(vi.fn<FileTextPort["read"]>());

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/principles/tests-are-ours.json",
        detail: "has no tests-are-ours.md beside it to hold its title and prose",
      },
    });
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("fails naming a facts file that does not fit its item's kind", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "rules", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "written-out-answers.json", kind: "file" },
            { name: "written-out-answers.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText = fileTextReading(
      vi
        .fn<FileTextPort["read"]>()
        .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_PAGE })
        .mockReturnValueOnce({ outcome: "ok", value: "{}" }),
    );

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/rules/written-out-answers.json",
        detail:
          '✖ Invalid input: expected string, received undefined\n  → at principle\n✖ Invalid option: expected one of "accepted"|"proposed"\n  → at standing',
      },
    });
  });

  it("fails naming a file it cannot read", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "principles", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "tests-are-ours.json", kind: "file" },
            { name: "tests-are-ours.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };
    const fileText = fileTextReading(
      vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/content/principles/tests-are-ours.md",
          detail: "EACCES",
        },
      }),
    );

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/content/principles/tests-are-ours.md",
        detail: "EACCES",
      },
    });
  });

  it("fails naming the root when the items name what the folder does not hold", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "rules", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "written-out-answers.json", kind: "file" },
            { name: "written-out-answers.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(
        vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_PAGE })
          .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_FACTS }),
      ),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read({});

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content",
        detail: expect.stringContaining("names tests-are-ours, which the catalogue does not hold"),
      },
    });
  });
});
