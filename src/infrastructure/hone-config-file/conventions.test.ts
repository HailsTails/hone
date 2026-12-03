import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { type ConventionsReading, DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { conventionsOf, conventionsWireOf } from "./conventions.ts";

describe("conventionsOf", () => {
  it("gives the defaults, and names no key as declared, when the file declares none", () => {
    expect(conventionsOf({ document: {} })).toEqual({
      outcome: "ok",
      value: { conventions: DEFAULT_CONVENTIONS, declared: [] },
    });
  });

  it("reads every declared key into typed values, in place of its default, and names each one declared", () => {
    expect(
      conventionsOf({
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
      }),
    ).toEqual<{ readonly outcome: "ok"; readonly value: ConventionsReading }>({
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
            { name: "domain", role: "domain", folders: [repoPathOf("src/domain")], reaches: [] },
            {
              name: "application",
              role: "application",
              folders: [repoPathOf("src/application")],
              reaches: ["domain"],
            },
            {
              name: "adapters",
              role: "adapters",
              folders: [repoPathOf("src/adapters"), repoPathOf("web/adapters")],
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
      name: "one folder in two layers",
      document: {
        layers: [
          { name: "domain", role: "domain", folders: ["src/core"] },
          { name: "adapters", role: "adapters", folders: ["src/core"] },
        ],
      },
      refusal:
        "✖ src/core is listed more than once; a folder belongs to one layer, once\n  → at layers",
    },
    {
      name: "two layers of one name",
      document: {
        layers: [
          { name: "core", role: "domain", folders: ["src/domain"] },
          { name: "core", role: "adapters", folders: ["src/adapters"] },
        ],
      },
      refusal: "✖ core names more than one layer; a layer name is used once\n  → at layers",
    },
    {
      name: "a layer reaching a later layer",
      document: {
        layers: [
          { name: "domain", role: "domain", folders: ["src/domain"], reaches: ["adapters"] },
          { name: "adapters", role: "adapters", folders: ["src/adapters"] },
        ],
      },
      refusal:
        "✖ domain reaches adapters, which is not listed before it; a layer reaches only earlier layers\n  → at layers",
    },
    {
      name: "a layer reaching itself",
      document: {
        layers: [{ name: "domain", role: "domain", folders: ["src/domain"], reaches: ["domain"] }],
      },
      refusal:
        "✖ domain reaches domain, which is not listed before it; a layer reaches only earlier layers\n  → at layers",
    },
    {
      name: "a layer reaching an unknown layer",
      document: {
        layers: [
          { name: "domain", role: "domain", folders: ["src/domain"] },
          { name: "adapters", role: "adapters", folders: ["src/adapters"], reaches: ["core"] },
        ],
      },
      refusal:
        "✖ adapters reaches core, which is not listed before it; a layer reaches only earlier layers\n  → at layers",
    },
    {
      name: "a layer reaching one layer twice",
      document: {
        layers: [
          { name: "domain", role: "domain", folders: ["src/domain"] },
          {
            name: "adapters",
            role: "adapters",
            folders: ["src/adapters"],
            reaches: ["domain", "domain"],
          },
        ],
      },
      refusal: "✖ adapters reaches domain more than once\n  → at layers",
    },
    {
      name: "no layers",
      document: { layers: [] },
      refusal: "✖ layers lists at least one layer\n  → at layers",
    },
    {
      name: "a layer with no folders",
      document: { layers: [{ name: "domain", role: "domain", folders: [] }] },
      refusal: "✖ Too small: expected array to have >=1 items\n  → at layers[0].folders",
    },
    {
      name: "a role the model does not name",
      document: { layers: [{ name: "infrastructure", role: "ports", folders: ["src/ports"] }] },
      refusal:
        '✖ Invalid option: expected one of "domain"|"application"|"adapters"|"root"\n  → at layers[0].role',
    },
    {
      name: "a layer name that is a path",
      document: { layers: [{ name: "src/domain", role: "domain", folders: ["src/domain"] }] },
      refusal: "✖ a layer name is one name part, such as domain\n  → at layers[0].name",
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
    expect(conventionsOf({ document })).toEqual({
      outcome: "failed",
      error: { kind: "malformed", detail: refusal },
    });
  });
});

describe("conventionsWireOf", () => {
  it("writes nothing for conventions that were not declared", () => {
    expect(
      conventionsWireOf({ reading: { conventions: DEFAULT_CONVENTIONS, declared: [] } }),
    ).toEqual({});
  });

  it("writes the generated files, the layers and the test files that were declared, each under its own key", () => {
    expect(
      conventionsWireOf({
        reading: {
          conventions: {
            generated: [{ files: ["generated/*.ts"], outsideParty: "codegen" }],
            layers: [
              { name: "domain", role: "domain", folders: [repoPathOf("src/domain")], reaches: [] },
              {
                name: "adapters",
                role: "adapters",
                folders: [repoPathOf("src/adapters")],
                reaches: [],
              },
            ],
            testFiles: {
              suffixes: ["spec"],
              folders: ["__tests__"],
              integrationSuffixes: ["integration"],
            },
          },
          declared: ["generated", "layers", "testFiles"],
        },
      }),
    ).toEqual({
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
