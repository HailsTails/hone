import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { type ConventionsReading, DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { conventionsOf, conventionsWireOf } from "./conventions.ts";

describe("conventionsOf", () => {
  it("gives the defaults, and names no key as declared, when the file declares none", () => {
    const read = conventionsOf({ document: {} });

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

    const read = conventionsOf({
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
      },
    });

    expect(read).toEqual<{ readonly outcome: "ok"; readonly value: ConventionsReading }>({
      outcome: "ok",
      value: {
        conventions: {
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
        },
        declared: ["generated", "layers", "testFiles"],
      },
    });
  });

  it("reads declared test files with no integration suffixes as naming the integration suffix", () => {
    const document = { testFiles: { suffixes: ["spec"], folders: [] } };

    const reading = conventionsOf({ document });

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

    const reading = conventionsOf({ document });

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

    const reading = conventionsOf({ document });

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

    const reading = conventionsOf({ document });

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

    const reading = conventionsOf({ document });

    expect(reading).toEqual({ outcome: "failed", error: { kind: "layers-object-form" } });
  });

  it("refuses a layer given one folder as text as malformed, not as needing the upgrade", () => {
    const document = { layers: { domain: "src/domain" } };

    const reading = conventionsOf({ document });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        detail: "✖ Invalid input: expected array, received object\n  → at layers",
      },
    });
  });

  it.each([
    {
      name: "a generated entry with no outside party",
      document: { generated: [{ files: ["src/generated/**"], outsideParty: "" }] },
      refusal:
        "✖ Too small: expected string to have >=1 characters\n  → at generated[0].outsideParty",
    },
    {
      name: "a generated entry that names files anywhere",
      document: {
        generated: [{ files: ["**/*.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry that names files under any folder",
      document: {
        generated: [{ files: ["*/**"], outsideParty: "@graphql-codegen/cli" }],
      },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry that names files at the repository root",
      document: {
        generated: [{ files: ["*.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry using an opening bracket",
      document: {
        generated: [{ files: ["src/api/[ab.ts"], outsideParty: "@graphql-codegen/cli" }],
      },
      refusal:
        "✖ a generated entry uses only *, ** and ? as wildcards\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry using a closing bracket",
      document: { generated: [{ files: ["src/api/a].ts"], outsideParty: "@graphql-codegen/cli" }] },
      refusal:
        "✖ a generated entry uses only *, ** and ? as wildcards\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry using an opening brace",
      document: { generated: [{ files: ["src/api/{a.ts"], outsideParty: "@graphql-codegen/cli" }] },
      refusal:
        "✖ a generated entry uses only *, ** and ? as wildcards\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry using a closing brace",
      document: { generated: [{ files: ["src/api/a}.ts"], outsideParty: "@graphql-codegen/cli" }] },
      refusal:
        "✖ a generated entry uses only *, ** and ? as wildcards\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry using a negation",
      document: { generated: [{ files: ["src/api/!a.ts"], outsideParty: "@graphql-codegen/cli" }] },
      refusal:
        "✖ a generated entry uses only *, ** and ? as wildcards\n  → at generated[0].files[0]",
    },
    {
      name: "a generated folder written with a trailing /",
      document: {
        generated: [{ files: ["src/generated/"], outsideParty: "@graphql-codegen/cli" }],
      },
      refusal:
        "✖ a generated entry names a folder without a trailing /\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry that names every file",
      document: { generated: [{ files: ["*"], outsideParty: "@graphql-codegen/cli" }] },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a layer folder that is a glob",
      document: { layers: [{ name: "domain", role: "domain", folders: ["src/*/domain"] }] },
      refusal: "✖ a layer lists folders git tracks, not globs\n  → at layers[0].folders[0]",
    },
    {
      name: "test files with no suffix",
      document: { testFiles: { suffixes: [], folders: ["__tests__"] } },
      refusal: "✖ testFiles names at least one suffix\n  → at testFiles.suffixes[0]",
    },
    {
      name: "a test-file suffix written with its dot",
      document: { testFiles: { suffixes: [".spec"], folders: [] } },
      refusal:
        "✖ a test-file suffix is the name part before the extension\n  → at testFiles.suffixes[0]",
    },
    {
      name: "a test folder written as a path",
      document: { testFiles: { suffixes: ["test"], folders: ["src/__tests__"] } },
      refusal: "✖ a test folder is one folder name, not a path\n  → at testFiles.folders[0]",
    },
    {
      name: "test files with no folders key",
      document: { testFiles: { suffixes: ["test"] } },
      refusal: "✖ Invalid input: expected array, received undefined\n  → at testFiles.folders",
    },
    {
      name: "an integration suffix written with its dot",
      document: {
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [".integration"] },
      },
      refusal:
        "✖ a test-file suffix is the name part before the extension\n  → at testFiles.integrationSuffixes[0]",
    },
    {
      name: "a name part that is both a test suffix and an integration suffix",
      document: {
        testFiles: { suffixes: ["test", "it"], folders: [], integrationSuffixes: ["it"] },
      },
      refusal:
        "✖ it is both a test suffix and an integration suffix; a name part holds one role\n  → at testFiles.integrationSuffixes",
    },
    {
      name: "a conventions key, which is not a category in version 2",
      document: { conventions: { generated: [] } },
      refusal: '✖ Unrecognized key: "conventions"',
    },
  ])("refuses $name", ({ document, refusal }) => {
    const read = conventionsOf({ document });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "malformed", detail: refusal },
    });
  });
});

describe("conventionsWireOf", () => {
  it("writes nothing for conventions that were not declared", () => {
    const wire = conventionsWireOf({ reading: { conventions: DEFAULT_CONVENTIONS, declared: [] } });

    expect(wire).toEqual({});
  });

  it("writes the generated files, the layers and the test files that were declared, each under its own key", () => {
    const folders = everyOk({
      entries: ["src/domain", "src/adapters"] as const,
      resolve: createRepoPath,
    });
    assert(folders.outcome === "ok");
    const [domain, adapters] = folders.value;

    const wire = conventionsWireOf({
      reading: {
        conventions: {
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
        },
        declared: ["generated", "layers", "testFiles"],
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
    });
  });
});
