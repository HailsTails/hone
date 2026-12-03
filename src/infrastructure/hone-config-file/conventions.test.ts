import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { type ConventionsReading, DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { conventionsOf, conventionsWireOf } from "./conventions.ts";

describe("conventionsOf", () => {
  it("gives the defaults, and names no key as declared, when the file declares none", () => {
    expect(conventionsOf({ document: { layers: {} } })).toEqual({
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
          layers: {
            domain: ["src/domain"],
            application: ["src/application"],
            adapters: ["src/adapters", "web/adapters"],
          },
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
            { layer: "domain", folders: [repoPathOf("src/domain")] },
            { layer: "application", folders: [repoPathOf("src/application")] },
            {
              layer: "adapters",
              folders: [repoPathOf("src/adapters"), repoPathOf("web/adapters")],
            },
          ],
          testFiles: { suffixes: ["spec"], folders: ["__tests__"], integrationSuffixes: ["slow"] },
        },
        declared: ["generated", "layers", "testFiles"],
      },
    });
  });

  it("reads declared test files with no integration suffixes as naming the integration suffix", () => {
    const document = { layers: {}, testFiles: { suffixes: ["spec"], folders: [] } };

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
    const document = { layers: {}, testFiles: { suffixes: ["test", "integration"], folders: [] } };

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
      layers: {},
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

  it("keeps layers inner to outer and only those declared", () => {
    expect(
      conventionsOf({
        document: { layers: { adapters: ["src/adapters"], domain: ["src/domain"] } },
      }),
    ).toMatchObject({
      outcome: "ok",
      value: {
        conventions: {
          layers: [
            { layer: "domain", folders: ["src/domain"] },
            { layer: "adapters", folders: ["src/adapters"] },
          ],
        },
        declared: ["layers"],
      },
    });
  });

  type RefusalRow = { readonly name: string; readonly document: unknown; readonly refusal: string };

  it.each<RefusalRow>([
    {
      name: "a generated entry with no outside party",
      document: { generated: [{ files: ["src/generated/**"], outsideParty: "" }], layers: {} },
      refusal:
        "✖ Too small: expected string to have >=1 characters\n  → at generated[0].outsideParty",
    },
    {
      name: "a generated entry that names files anywhere",
      document: {
        generated: [{ files: ["**/*.ts"], outsideParty: "@graphql-codegen/cli" }],
        layers: {},
      },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry that names files under any folder",
      document: {
        generated: [{ files: ["*/**"], outsideParty: "@graphql-codegen/cli" }],
        layers: {},
      },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry that names files at the repository root",
      document: {
        generated: [{ files: ["*.ts"], outsideParty: "@graphql-codegen/cli" }],
        layers: {},
      },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a generated entry that names every file",
      document: { generated: [{ files: ["*"], outsideParty: "@graphql-codegen/cli" }], layers: {} },
      refusal: "✖ a generated entry names files under a named folder\n  → at generated[0].files[0]",
    },
    {
      name: "a layer folder that is a glob",
      document: { layers: { domain: ["src/*/domain"] } },
      refusal: "✖ a layer lists folders git tracks, not globs\n  → at layers.domain[0]",
    },
    {
      name: "a layer folder inside another layer's folder",
      document: { layers: { domain: ["src"], adapters: ["src/adapters"] } },
      refusal: "✖ src/adapters is inside src; no layer folder sits inside another\n  → at layers",
    },
    {
      name: "one folder in two layers",
      document: { layers: { domain: ["src/core"], adapters: ["src/core"] } },
      refusal:
        "✖ src/core is listed more than once; a folder belongs to one layer, once\n  → at layers",
    },
    {
      name: "one folder twice in one layer",
      document: { layers: { domain: ["src/domain", "src/domain"] } },
      refusal:
        "✖ src/domain is listed more than once; a folder belongs to one layer, once\n  → at layers",
    },
    {
      name: "a layer the model does not name",
      document: { layers: { infrastructure: ["src/infrastructure"] } },
      refusal: '✖ Unrecognized key: "infrastructure"\n  → at layers',
    },
    {
      name: "test files with no suffix",
      document: { layers: {}, testFiles: { suffixes: [], folders: ["__tests__"] } },
      refusal: "✖ testFiles names at least one suffix\n  → at testFiles.suffixes[0]",
    },
    {
      name: "a test-file suffix written with its dot",
      document: { layers: {}, testFiles: { suffixes: [".spec"], folders: [] } },
      refusal:
        "✖ a test-file suffix is the name part before the extension\n  → at testFiles.suffixes[0]",
    },
    {
      name: "a test folder written as a path",
      document: { layers: {}, testFiles: { suffixes: ["test"], folders: ["src/__tests__"] } },
      refusal: "✖ a test folder is one folder name, not a path\n  → at testFiles.folders[0]",
    },
    {
      name: "test files with no folders key",
      document: { layers: {}, testFiles: { suffixes: ["test"] } },
      refusal: "✖ Invalid input: expected array, received undefined\n  → at testFiles.folders",
    },
    {
      name: "an integration suffix written with its dot",
      document: {
        layers: {},
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [".integration"] },
      },
      refusal:
        "✖ a test-file suffix is the name part before the extension\n  → at testFiles.integrationSuffixes[0]",
    },
    {
      name: "a name part that is both a test suffix and an integration suffix",
      document: {
        layers: {},
        testFiles: { suffixes: ["test", "it"], folders: [], integrationSuffixes: ["it"] },
      },
      refusal:
        "✖ it is both a test suffix and an integration suffix; a name part holds one role\n  → at testFiles.integrationSuffixes",
    },
    {
      name: "a conventions key, which is not a category in version 2",
      document: { conventions: { generated: [] }, layers: {} },
      refusal: '✖ Unrecognized key: "conventions"',
    },
  ])("refuses $name", ({ document, refusal }) => {
    expect(conventionsOf({ document })).toEqual({ outcome: "failed", error: refusal });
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
            layers: [{ layer: "domain", folders: [repoPathOf("src/domain")] }],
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
      layers: { domain: ["src/domain"] },
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
    });
  });
});
