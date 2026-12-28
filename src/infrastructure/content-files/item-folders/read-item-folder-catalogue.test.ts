import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { CatalogueFault } from "../../../domain/language-layer/catalogue-fault.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import { createPathPort } from "../../node/path-port.ts";
import type { MapRecipeToSplit } from "./found-item.ts";
import type { ReadCheckForms } from "./item-document.ts";
import {
  type BesideItemFolder,
  createItemFolderCatalogueRepository,
} from "./read-item-folder-catalogue.ts";

const ROOT = "/content";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => ROOT });

const NOTHING_BESIDE: BesideItemFolder = {
  namedChecks: [],
  reviewOnlyChecks: [],
  findFormRepeats: () => [],
  findFaults: vi.fn<BesideItemFolder["findFaults"]>().mockReturnValue([]),
  readCheckForms: () => ({ outcome: "ok", value: [] }),
  formatsOfToday: {},
};

const WRITTEN_OUT_ANSWERS_PAGE = "# Written-out answers\n";

const WRITTEN_OUT_ANSWERS_FACTS = '{ "principle": "tests-are-ours", "standing": "accepted" }';

const EXAMPLE_FACTS =
  '{ "answers": [{ "check": "date-used-directly#clock-sources", "form": "a-date-call" }] }';

const RECIPE_FACTS =
  '{ "serves": [{ "rule": "written-out-answers" }], "standing": "accepted", "reason": { "text": "the world is passed in", "standing": "accepted" } }';

const fileTextReading = (read: FileTextPort["read"]): FileTextPort => ({
  read,
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

const createAssemblyDirectory = (): DirectoryPort => ({
  list: vi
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
        { name: "world-values-through-a-port", kind: "directory" },
        { name: "world-values-through-a-port.json", kind: "file" },
        { name: "world-values-through-a-port.md", kind: "file" },
      ],
    })
    .mockReturnValueOnce({
      outcome: "ok",
      value: [
        { name: "a-date-call.json", kind: "file" },
        { name: "a-date-call.md", kind: "file" },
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
    }),
  create: vi.fn<DirectoryPort["create"]>(),
});

const createPrincipleDirectory = (): DirectoryPort => ({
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
});

const createAssemblyFileText = (): FileTextPort =>
  fileTextReading(
    vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "# Does one job\n" })
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "standing": "accepted", "owes": [{ "rule": "written-out-answers" }, { "principle": "tests-are-ours" }] }',
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: "# Tests are ours\n\nWhy tests are ours, which the tool never reads.\n",
      })
      .mockReturnValueOnce({ outcome: "ok", value: "{}" })
      .mockReturnValueOnce({ outcome: "ok", value: "# Authorised location\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "an authorised location" }' })
      .mockReturnValueOnce({ outcome: "ok", value: "# Debt\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "phrase": "debt" }' })
      .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_PAGE })
      .mockReturnValueOnce({ outcome: "ok", value: WRITTEN_OUT_ANSWERS_FACTS })
      .mockReturnValueOnce({ outcome: "ok", value: "# World values, as found\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "as": "found" }' })
      .mockReturnValueOnce({ outcome: "ok", value: "# A date call\n" })
      .mockReturnValueOnce({ outcome: "ok", value: EXAMPLE_FACTS })
      .mockReturnValueOnce({ outcome: "ok", value: "# Date used directly\n" })
      .mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "group": "The outside world reached directly", "seen": "Any use of Date.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "rule": "written-out-answers" }, { "principle": "tests-are-ours" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": ["world-values-through-a-port"], "correctUses": [{ "situation": "correct use", "kind": "debt" }] }',
      })
      .mockReturnValueOnce({ outcome: "ok", value: "# Clock sources\n" })
      .mockReturnValueOnce({
        outcome: "ok",
        value: '{ "fixes": { "a-date-call": "Read the time through a port." } }',
      }),
  );

const createAssembledReferences = () => {
  const acme = { name: "acme" };
  const principle = { name: "tests-are-ours", ruleSet: acme, title: "Tests are ours" };
  const rule = {
    name: "written-out-answers",
    principle,
    ruleSet: acme,
    standing: "accepted",
    title: "Written-out answers",
  };
  const owedCase = {
    name: "does-one-job",
    owes: [
      { kind: "rule", rule },
      { kind: "principle", principle },
    ],
    ruleSet: acme,
    standing: "accepted",
    title: "Does one job",
  };
  const recipe = {
    name: "world-values-through-a-port",
    reason: { standing: "accepted", text: "the world is passed in" },
    ruleSet: acme,
    standing: "accepted",
    title: "World values through a port",
  };

  const debt = { name: "debt", phrase: "debt", title: "Debt", todaysFormat: "none-yet" };
  const symptom = {
    ruleSet: acme,
    name: "date-used-directly",
    sourceFile: "/content/typescript/symptoms/date-used-directly.md",
    title: "Date used directly",
    seen: "Any use of Date.",
    breachUsuallySits: "in the unit",
    mayIndicate: [
      {
        case: owedCase,
        points: [
          { kind: "rule", rule: { ...rule, sourceFile: "/content/rules/written-out-answers.md" } },
          {
            kind: "principle",
            principle: { ...principle, sourceFile: "/content/principles/tests-are-ours.md" },
          },
        ],
      },
    ],
    correctUses: [{ kind: debt, situation: "correct use" }],
    recipes: [
      {
        ...recipe,
        examples: createAssembledExamples({
          splitPage: "world-values-through-a-port/a-split-call.md",
          filePage: "world-values-through-a-port/a-date-call.md",
        }),
      },
    ],
  };

  return { acme, principle, rule, owedCase, recipe, debt, symptom };
};

const createAssembledExamples = (request: {
  readonly splitPage: string;
  readonly filePage: string;
}) => {
  const answers = [
    {
      check: {
        name: "clock-sources",
        symptom: { ruleSet: { name: "acme" }, name: "date-used-directly" },
      },
      form: "a-date-call",
    },
  ];
  return [
    {
      name: "a-split-call",
      page: request.splitPage,
      answers,
    },
    {
      name: "a-date-call",
      page: request.filePage,
      answers,
    },
  ];
};

const createAssembledContent = () => {
  const { acme, principle, rule, owedCase, recipe, debt, symptom } = createAssembledReferences();

  return {
    principles: [{ ...principle, sourceFile: "/content/principles/tests-are-ours.md" }],
    rules: [{ ...rule, sourceFile: "/content/rules/written-out-answers.md" }],
    cases: [{ ...owedCase, sourceFile: "/content/cases/does-one-job.md" }],
    recipes: [
      {
        ...recipe,
        sourceFile: "/content/typescript/recipes/world-values-through-a-port.md",
        examples: createAssembledExamples({
          splitPage: "/content/typescript/recipes/world-values-through-a-port.md#a-split-call",
          filePage: "/content/typescript/recipes/world-values-through-a-port/a-date-call.md",
        }),
      },
    ],
    recordKinds: [
      {
        name: "authorised-location",
        phrase: "an authorised location",
        title: "Authorised location",
        todaysFormat: "authorised-location",
      },
      debt,
    ],
    symptoms: [symptom],
    checks: [
      {
        name: "clock-sources",
        symptom: { ruleSet: acme, name: "date-used-directly" },
        page: "/content/typescript/symptoms/date-used-directly/clock-sources.md",
        forms: [{ name: "a-date-call", fix: "Read the time through a port." }],
        findingSpecifics: [],
      },
    ],
    namedBans: [],
    reviewOnlyChecks: ["date-used-directly#time-zones"],
  };
};

const createAssembly = (request: {
  readonly acmeRuleSet: RuleSetName;
  readonly root: AbsolutePath;
}) => {
  const fileText = createAssemblyFileText();
  const mapRecipeToSplit = vi.fn<MapRecipeToSplit>().mockReturnValue({
    outcome: "ok",
    value: {
      recipe: { page: "# World values through a port\n", facts: RECIPE_FACTS },
      examples: [{ name: "a-split-call", page: "# A split call\n", facts: EXAMPLE_FACTS }],
    },
  });
  const beside: BesideItemFolder = {
    namedChecks: ["date-used-directly#clock-sources"],
    reviewOnlyChecks: ["date-used-directly#time-zones"],
    findFormRepeats: () => [],
    findFaults: vi.fn<BesideItemFolder["findFaults"]>().mockReturnValue([]),
    readCheckForms: vi
      .fn<ReadCheckForms>()
      .mockReturnValue({ outcome: "ok", value: ["a-date-call"] }),
    formatsOfToday: { "authorised-location": "authorised-location" },
  };

  return {
    fileText,
    mapRecipeToSplit,
    beside,
    content: createAssembledContent(),
    request: {
      inheritedRecordKinds: [],
      mapRecipeToSplit,
      ruleSet: { name: request.acmeRuleSet },
      fileText,
      directory: createAssemblyDirectory(),
      path: PATH,
      root: request.root,
      beside,
    },
  };
};

describe("createItemFolderCatalogueRepository", () => {
  it("assembles a catalogue from the item files under its kind folders, each named by its file, titled by its heading and owned by the rule set it reads for, with each principle, rule, case, symptom, recipe and check placed by its file under the source prefix", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const assembly = createAssembly({
      acmeRuleSet: acmeRuleSet.value,
      root: root.value,
    });

    const holding = createItemFolderCatalogueRepository(assembly.request).read();

    expect(holding).toEqual({
      outcome: "ok",
      value: { held: "catalogue", content: assembly.content },
    });
  });

  it("reads each item's page then its facts, and the forms of its check beside, reading no other file", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const assembly = createAssembly({
      acmeRuleSet: acmeRuleSet.value,
      root: root.value,
    });

    createItemFolderCatalogueRepository(assembly.request).read();

    expect(assembly.fileText.read).toHaveBeenNthCalledWith(1, {
      path: "/content/cases/does-one-job.md",
    });
    expect(assembly.fileText.read).toHaveBeenNthCalledWith(2, {
      path: "/content/cases/does-one-job.json",
    });
    expect(assembly.fileText.read).toHaveBeenNthCalledWith(18, {
      path: "/content/typescript/symptoms/date-used-directly/clock-sources.json",
    });
    expect(assembly.fileText.read).toHaveBeenCalledTimes(18);
    expect(assembly.mapRecipeToSplit).toHaveBeenCalledExactlyOnceWith({
      page: "# World values, as found\n",
      facts: '{ "as": "found" }',
    });
    expect(assembly.beside.readCheckForms).toHaveBeenCalledExactlyOnceWith({
      symptom: "date-used-directly",
      check: "clock-sources",
    });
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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(vi.fn<FileTextPort["read"]>()),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(vi.fn<FileTextPort["read"]>()),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/typescript/symptoms/a/b/c.md",
        detail: { kind: "item", fault: { kind: "outside-item-folders" } },
      },
    });
  });

  it("fails naming a recipe's facts file that does not split", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "a.json", kind: "file" },
            { name: "a.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>().mockReturnValue({
        outcome: "failed",
        error: [
          {
            kind: "field-refused",
            path: ["examples", 3, "anchor"],
            refusal: { kind: "missing" },
          },
        ],
      }),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(
        vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "# A\n" }),
      ),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/typescript/recipes/a.json",
        detail: {
          kind: "item",
          fault: {
            kind: "facts-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["examples", 3, "anchor"],
                refusal: { kind: "missing" },
              },
            ],
          },
        },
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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/principles/tests-are-ours.md",
        detail: {
          kind: "item",
          fault: { kind: "facts-file-missing", facts: "tests-are-ours.json" },
        },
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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/principles/tests-are-ours.json",
        detail: {
          kind: "item",
          fault: { kind: "page-missing", page: "tests-are-ours.md" },
        },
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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content/rules/written-out-answers.json",
        detail: {
          kind: "item",
          fault: {
            kind: "facts-refused",
            fields: [
              { kind: "field-refused", path: ["principle"], refusal: { kind: "missing" } },
              { kind: "field-refused", path: ["standing"], refusal: { kind: "missing" } },
            ],
          },
        },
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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText,
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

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
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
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
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content",
        detail: {
          kind: "catalogue",
          faults: [{ kind: "name-unheld", listing: "rules", name: "tests-are-ours" }],
        },
      },
    });
  });

  it("fails naming the root with the faults found beside the folder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const fault: CatalogueFault = { kind: "seen-name-unheld", name: "rebinding" };

    const holding = createItemFolderCatalogueRepository({
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [
        {
          name: "authorised-location",
          title: "Authorised location",
          phrase: "an authorised location",
          todaysFormat: "authorised-location",
        },
        { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
      ],
      ruleSet: "hone",
      fileText: fileTextReading(
        vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "# Tests are ours\n" })
          .mockReturnValueOnce({ outcome: "ok", value: "{}" }),
      ),
      directory: createPrincipleDirectory(),
      path: PATH,
      root: root.value,
      beside: {
        ...NOTHING_BESIDE,
        findFaults: vi.fn<BesideItemFolder["findFaults"]>().mockReturnValueOnce([fault]),
      },
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content",
        detail: { kind: "catalogue", faults: [fault] },
      },
    });
  });

  it("fails naming the root when a check named beside the folder has no item in it", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");

    const holding = createItemFolderCatalogueRepository({
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(
        vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "# Tests are ours\n" })
          .mockReturnValueOnce({ outcome: "ok", value: "{}" }),
      ),
      directory: createPrincipleDirectory(),
      path: PATH,
      root: root.value,
      beside: { ...NOTHING_BESIDE, namedChecks: ["rebinding#gone"] },
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content",
        detail: { kind: "item", fault: { kind: "check-unheld", check: "rebinding#gone" } },
      },
    });
  });

  it("fails naming the root when an example's recipe is not in the folder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const directory: DirectoryPort = {
      list: vi
        .fn<DirectoryPort["list"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "recipes", kind: "directory" }] })
        .mockReturnValueOnce({ outcome: "ok", value: [{ name: "gone", kind: "directory" }] })
        .mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "a-let.json", kind: "file" },
            { name: "a-let.md", kind: "file" },
          ],
        }),
      create: vi.fn<DirectoryPort["create"]>(),
    };

    const holding = createItemFolderCatalogueRepository({
      mapRecipeToSplit: vi.fn<MapRecipeToSplit>(),
      inheritedRecordKinds: [],
      ruleSet: "hone",
      fileText: fileTextReading(
        vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "# A let\n" })
          .mockReturnValueOnce({
            outcome: "ok",
            value: '{ "answers": [{ "check": "rebinding#test-body", "form": "a-let" }] }',
          }),
      ),
      directory,
      path: PATH,
      root: root.value,
      beside: NOTHING_BESIDE,
    }).read();

    expect(holding).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/content",
        detail: {
          kind: "item",
          fault: { kind: "recipe-unheld", recipe: "gone", example: "a-let" },
        },
      },
    });
  });
});
