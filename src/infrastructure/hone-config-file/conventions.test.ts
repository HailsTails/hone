import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { type ConventionsReading, DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { mapDocumentToConventions, mapConventionsReadingToWire } from "./conventions.ts";

describe("mapDocumentToConventions", () => {
  it("gives the defaults, and names no key as declared, when the file declares none", () => {
    const read = mapDocumentToConventions({ document: {} });

    expect(read).toEqual({
      outcome: "ok",
      value: { conventions: DEFAULT_CONVENTIONS, declared: [] },
    });
  });

  it("reads every declared key into typed values, in place of its default, and names each one declared", () => {
    const folders = everyOk({
      entries: ["src/domain", "src/application", "src/adapters", "web/adapters"] as const,
      resolve: createRepoPath,
    });
    assert(folders.outcome === "ok");
    const [domain, application, adapters, webAdapters] = folders.value;

    const read = mapDocumentToConventions({
      document: {
        generated: [
          {
            files: ["src/graphql/generated/**", "src/api/*.gen.ts"],
            outsideParty: "@graphql-codegen/cli",
          },
        ],
        layers: [
          { name: "domain", role: "domain", folders: ["src/domain"] },
          { name: "application", role: "application", folders: ["src/application"] },
          {
            name: "adapters",
            role: "adapters",
            folders: ["src/adapters", "web/adapters"],
            reaches: ["domain"],
          },
        ],
        testFiles: { suffixes: ["spec"], folders: ["__tests__"], integrationSuffixes: ["slow"] },
        fixtures: ["testdata"],
      },
    });

    expect(read).toEqual<{ readonly outcome: "ok"; readonly value: ConventionsReading }>({
      outcome: "ok",
      value: {
        conventions: {
          contexts: [],
          generated: [
            {
              files: ["src/graphql/generated/**", "src/api/*.gen.ts"],
              outsideParty: "@graphql-codegen/cli",
            },
          ],
          layers: [
            { name: "domain", role: "domain", folders: [domain], reaches: [] },
            {
              name: "application",
              role: "application",
              folders: [application],
              reaches: ["domain"],
            },
            {
              name: "adapters",
              role: "adapters",
              folders: [adapters, webAdapters],
              reaches: ["domain"],
            },
          ],
          testFiles: { suffixes: ["spec"], folders: ["__tests__"], integrationSuffixes: ["slow"] },
          fixtures: ["testdata"],
        },
        declared: ["generated", "layers", "testFiles", "fixtures"],
      },
    });
  });

  it("reads an empty fixture list as declaring no fixture folders", () => {
    const read = mapDocumentToConventions({ document: { fixtures: [] } });

    expect(read).toEqual<{ readonly outcome: "ok"; readonly value: ConventionsReading }>({
      outcome: "ok",
      value: { conventions: { ...DEFAULT_CONVENTIONS, fixtures: [] }, declared: ["fixtures"] },
    });
  });

  it("reads declared test files with no integration suffixes as naming the integration suffix", () => {
    const document = { testFiles: { suffixes: ["spec"], folders: [] } };

    const reading = mapDocumentToConventions({ document });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
        },
        declared: ["testFiles"],
      },
    });
  });

  it("leaves out the default integration suffix when the test suffixes already name it", () => {
    const document = { testFiles: { suffixes: ["test", "integration"], folders: [] } };

    const reading = mapDocumentToConventions({ document });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          testFiles: { suffixes: ["test", "integration"], folders: [], integrationSuffixes: [] },
        },
        declared: ["testFiles"],
      },
    });
  });

  it("reads an empty integration suffix list as every test being a unit test", () => {
    const document = {
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
    };

    const reading = mapDocumentToConventions({ document });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
        },
        declared: ["testFiles"],
      },
    });
  });

  it("reads nested layer folders and several layers sharing a role, each reaching every earlier layer", () => {
    const document = {
      layers: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "ports", role: "application", folders: ["src/application/ports"] },
        { name: "application", role: "application", folders: ["src/application"] },
        { name: "entry", role: "root", folders: ["src"] },
      ],
    };

    const reading = mapDocumentToConventions({ document });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          layers: [
            { name: "domain", role: "domain", folders: ["src/domain"], reaches: [] },
            {
              name: "ports",
              role: "application",
              folders: ["src/application/ports"],
              reaches: ["domain"],
            },
            {
              name: "application",
              role: "application",
              folders: ["src/application"],
              reaches: ["domain", "ports"],
            },
            {
              name: "entry",
              role: "root",
              folders: ["src"],
              reaches: ["domain", "ports", "application"],
            },
          ],
        },
        declared: ["layers"],
      },
    });
  });

  it("refuses layers in their earlier object form as needing the upgrade", () => {
    const document = { layers: { domain: ["src/domain"] } };

    const reading = mapDocumentToConventions({ document });

    expect(reading).toEqual({ outcome: "failed", error: { kind: "layers-object-form" } });
  });

  it("reads declared contexts, upstream first, and names them declared", () => {
    const document = {
      contexts: [
        { name: "kernel", folders: ["src/domain/kernel"], reaches: [] },
        { name: "run", folders: ["src/domain/run", "src/application/run"], reaches: ["kernel"] },
      ],
    };

    const reading = mapDocumentToConventions({ document });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        conventions: {
          ...DEFAULT_CONVENTIONS,
          contexts: [
            { name: "kernel", folders: ["src/domain/kernel"], reaches: [] },
            {
              name: "run",
              folders: ["src/domain/run", "src/application/run"],
              reaches: ["kernel"],
            },
          ],
        },
        declared: ["contexts"],
      },
    });
  });

  it.each([
    {
      name: "naming a misspelt layer",
      layers: { domian: ["src/domain"] },
      field: "domian",
      refusal: { kind: "key-not-allowed" },
    },
    {
      name: "giving one folder as text",
      layers: { domain: "src/domain" },
      field: "domain",
      refusal: { kind: "wrong-type", type: "array" },
    },
  ])(
    "refuses an earlier object form $name as malformed, naming the key, since the upgrade cannot read it either",
    ({ layers, field, refusal }) => {
      const document = { layers };

      const reading = mapDocumentToConventions({ document });

      expect(reading).toEqual({
        outcome: "failed",
        error: {
          kind: "malformed",
          faults: [{ kind: "field-refused", path: ["layers", field], refusal }],
        },
      });
    },
  );

  it.each([
    {
      name: "contexts that break each of the list's rules",
      document: {
        contexts: [
          { name: "kernel", folders: ["src/domain/kernel"], reaches: ["run", "run"] },
          { name: "kernel", folders: ["src/domain/kernel"], reaches: [] },
        ],
      },
      faults: [
        { kind: "context-named-twice", context: "kernel" },
        { kind: "context-folder-listed-twice", folder: "src/domain/kernel" },
        { kind: "later-context-reached", context: "kernel", reached: "run" },
        { kind: "later-context-reached", context: "kernel", reached: "run" },
        { kind: "context-reached-twice", context: "kernel", reached: "run" },
      ],
    },
    {
      name: "a context folder written as a glob",
      document: { contexts: [{ name: "billing", folders: ["src/billing/*"], reaches: [] }] },
      faults: [
        {
          kind: "field-refused",
          path: ["contexts", 0, "folders", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "a context with no reaches",
      document: { contexts: [{ name: "billing", folders: ["src/billing"] }] },
      faults: [
        {
          kind: "field-refused",
          path: ["contexts", 0, "reaches"],
          refusal: { kind: "missing" },
        },
      ],
    },
    {
      name: "a context name of two name parts",
      document: { contexts: [{ name: "billing run", folders: ["src/billing"], reaches: [] }] },
      faults: [
        {
          kind: "field-refused",
          path: ["contexts", 0, "name"],
          refusal: { kind: "text-misformed", form: "context-name" },
        },
      ],
    },
    {
      name: "a generated entry with no outside party",
      document: { generated: [{ files: ["src/generated/**"], outsideParty: "" }] },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "outsideParty"],
          refusal: { kind: "text-too-short", minimum: 1 },
        },
      ],
    },
    {
      name: "a generated entry that names files anywhere",
      document: {
        generated: [{ files: ["**/*.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-folder" },
        },
      ],
    },
    {
      name: "a generated entry that names files under any folder",
      document: {
        generated: [{ files: ["*/**"], outsideParty: "@graphql-codegen/cli" }],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-folder" },
        },
      ],
    },
    {
      name: "a generated entry that names files at the repository root",
      document: {
        generated: [{ files: ["*.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-folder" },
        },
      ],
    },
    {
      name: "a generated entry using an opening bracket",
      document: {
        generated: [{ files: ["src/api/[ab.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-wildcards" },
        },
      ],
    },
    {
      name: "a generated entry using a closing bracket",
      document: { generated: [{ files: ["src/api/a].ts"], outsideParty: "@graphql-codegen/cli" }] },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-wildcards" },
        },
      ],
    },
    {
      name: "a generated entry using an opening brace",
      document: { generated: [{ files: ["src/api/{a.ts"], outsideParty: "@graphql-codegen/cli" }] },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-wildcards" },
        },
      ],
    },
    {
      name: "a generated entry using a closing brace",
      document: { generated: [{ files: ["src/api/a}.ts"], outsideParty: "@graphql-codegen/cli" }] },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-wildcards" },
        },
      ],
    },
    {
      name: "a generated entry using a negation",
      document: { generated: [{ files: ["src/api/!a.ts"], outsideParty: "@graphql-codegen/cli" }] },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-wildcards" },
        },
      ],
    },
    {
      name: "a generated folder written with a trailing /",
      document: {
        generated: [{ files: ["src/generated/"], outsideParty: "@graphql-codegen/cli" }],
      },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-ending" },
        },
      ],
    },
    {
      name: "a generated entry that names every file",
      document: { generated: [{ files: ["*"], outsideParty: "@graphql-codegen/cli" }] },
      faults: [
        {
          kind: "field-refused",
          path: ["generated", 0, "files", 0],
          refusal: { kind: "text-misformed", form: "generated-folder" },
        },
      ],
    },
    {
      name: "a layer folder that is a glob",
      document: { layers: [{ name: "domain", role: "domain", folders: ["src/*/domain"] }] },
      faults: [
        {
          kind: "field-refused",
          path: ["layers", 0, "folders", 0],
          refusal: { kind: "text-misformed", form: "repo-path-without-wildcards" },
        },
      ],
    },
    {
      name: "test files with no suffix",
      document: { testFiles: { suffixes: [], folders: ["__tests__"] } },
      faults: [
        { kind: "field-refused", path: ["testFiles", "suffixes", 0], refusal: { kind: "missing" } },
      ],
    },
    {
      name: "a test-file suffix written with its dot",
      document: { testFiles: { suffixes: [".spec"], folders: [] } },
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles", "suffixes", 0],
          refusal: { kind: "text-misformed", form: "test-file-suffix" },
        },
      ],
    },
    {
      name: "a test folder written as a path",
      document: { testFiles: { suffixes: ["test"], folders: ["src/__tests__"] } },
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles", "folders", 0],
          refusal: { kind: "text-misformed", form: "folder-name" },
        },
      ],
    },
    {
      name: "test files with no folders key",
      document: { testFiles: { suffixes: ["test"] } },
      faults: [
        { kind: "field-refused", path: ["testFiles", "folders"], refusal: { kind: "missing" } },
      ],
    },
    {
      name: "an integration suffix written with its dot",
      document: {
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [".integration"] },
      },
      faults: [
        {
          kind: "field-refused",
          path: ["testFiles", "integrationSuffixes", 0],
          refusal: { kind: "text-misformed", form: "test-file-suffix" },
        },
      ],
    },
    {
      name: "a name part that is both a test suffix and an integration suffix",
      document: {
        testFiles: { suffixes: ["test", "it"], folders: [], integrationSuffixes: ["it"] },
      },
      faults: [{ kind: "suffix-in-two-roles", suffix: "it" }],
    },
    {
      name: "a fixture folder written as a path",
      document: { fixtures: ["test/fixtures"] },
      faults: [
        {
          kind: "field-refused",
          path: ["fixtures", 0],
          refusal: { kind: "text-misformed", form: "folder-name" },
        },
      ],
    },
    {
      name: "an empty fixture folder name",
      document: { fixtures: [""] },
      faults: [
        {
          kind: "field-refused",
          path: ["fixtures", 0],
          refusal: { kind: "text-misformed", form: "folder-name" },
        },
      ],
    },
    {
      name: "a folder that is both a test folder and a fixture folder",
      document: {
        testFiles: { suffixes: ["test"], folders: ["__tests__"] },
        fixtures: ["__tests__"],
      },
      faults: [{ kind: "folder-in-two-roles", folder: "__tests__" }],
    },
    {
      name: "a conventions key, which is not a category in version 2",
      document: { conventions: { generated: [] } },
      faults: [
        { kind: "field-refused", path: ["conventions"], refusal: { kind: "key-not-allowed" } },
      ],
    },
  ])("refuses $name", ({ document, faults }) => {
    const read = mapDocumentToConventions({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "malformed", faults },
    });
  });
});

describe("mapDocumentToConventions, faults of several kinds at once", () => {
  it("gives the fields refused, then what the well-formed parts repeat", () => {
    const document = {
      generated: [{ files: ["src/api/a.ts"], outsideParty: "" }],
      layers: [{ name: "domain", role: "domain", folders: ["src/core", "src/core"] }],
      testFiles: { suffixes: ["it"], folders: ["held"], integrationSuffixes: ["it"] },
      fixtures: ["held"],
    };

    const read = mapDocumentToConventions({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["generated", 0, "outsideParty"],
            refusal: { kind: "text-too-short", minimum: 1 },
          },
          { kind: "layer-folder-listed-twice", folder: "src/core" },
          { kind: "suffix-in-two-roles", suffix: "it" },
          { kind: "folder-in-two-roles", folder: "held" },
        ],
      },
    });
  });

  it("gives every form a generated entry's name breaks", () => {
    const document = { generated: [{ files: ["*/[ab]/"], outsideParty: "codegen" }] };

    const read = mapDocumentToConventions({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [
          {
            kind: "field-refused",
            path: ["generated", 0, "files", 0],
            refusal: { kind: "text-misformed", form: "generated-folder" },
          },
          {
            kind: "field-refused",
            path: ["generated", 0, "files", 0],
            refusal: { kind: "text-misformed", form: "generated-wildcards" },
          },
          {
            kind: "field-refused",
            path: ["generated", 0, "files", 0],
            refusal: { kind: "text-misformed", form: "generated-ending" },
          },
        ],
      },
    });
  });
});

describe("mapConventionsReadingToWire", () => {
  it("writes declared contexts under their own key", () => {
    const folder = createRepoPath("src/domain/kernel");
    assert(folder.outcome === "ok");
    const contexts = [{ name: "kernel", folders: [folder.value], reaches: [] }];

    const wire = mapConventionsReadingToWire({
      reading: { conventions: { ...DEFAULT_CONVENTIONS, contexts }, declared: ["contexts"] },
    });

    expect(wire).toEqual({ contexts });
  });

  it("writes nothing for conventions that were not declared", () => {
    const wire = mapConventionsReadingToWire({
      reading: { conventions: DEFAULT_CONVENTIONS, declared: [] },
    });

    expect(wire).toEqual({});
  });

  it("writes the generated files, the layers, the test files and the fixture folders that were declared, each under its own key", () => {
    const folders = everyOk({
      entries: ["src/domain", "src/adapters"] as const,
      resolve: createRepoPath,
    });
    assert(folders.outcome === "ok");
    const [domain, adapters] = folders.value;

    const wire = mapConventionsReadingToWire({
      reading: {
        conventions: {
          contexts: [],
          generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
          layers: [
            { name: "domain", role: "domain", folders: [domain], reaches: [] },
            { name: "adapters", role: "adapters", folders: [adapters], reaches: [] },
          ],
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
          fixtures: ["testdata"],
        },
        declared: ["generated", "layers", "testFiles", "fixtures"],
      },
    });

    expect(wire).toEqual({
      generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
      layers: [
        { name: "domain", role: "domain", folders: ["src/domain"] },
        { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: [] },
      ],
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      fixtures: ["testdata"],
    });
  });
});
