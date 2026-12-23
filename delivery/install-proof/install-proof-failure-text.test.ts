import { describe, expect, it } from "vitest";

import { mapProofFailureToText, mapProofPassToText } from "./install-proof-failure-text.ts";

describe("mapProofFailureToText", () => {
  it.each([
    { step: { kind: "locate-package-root" }, pattern: /\bEACCES\b/u },
    {
      step: { kind: "read-arguments", given: ["--oops", "extra"] },
      pattern: /\["--oops","extra"\].*\bEACCES\b/u,
    },
    {
      step: { kind: "resolve-tarball", given: "dist/hone.tgz" },
      pattern: /\bdist\/hone\.tgz\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "read-file", file: "/pkg/package.json" },
      pattern: /\/pkg\/package\.json\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "settings-in", file: "/pkg/pnpm-workspace.yaml" },
      pattern: /\/pkg\/pnpm-workspace\.yaml\b.*\bEACCES\b/u,
    },
    { step: { kind: "create-temporary-root" }, pattern: /\bEACCES\b/u },
    { step: { kind: "remove-temporary-root" }, pattern: /\bEACCES\b/u },
    {
      step: { kind: "copy-tarball", given: "dist/hone.tgz" },
      pattern: /\bdist\/hone\.tgz\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "locate-tarball", consumer: "workspace" },
      pattern: /\bworkspace\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "prepare-consumer", repo: "/scratch/audit" },
      pattern: /\/scratch\/audit\b.*\bEACCES\b/u,
    },
    { step: { kind: "install-tarball", consumer: "audit" }, pattern: /\baudit\b.*\bEACCES\b/u },
    { step: { kind: "ship-no-source", consumer: "eslint" }, pattern: /\beslint\b.*\bEACCES\b/u },
    { step: { kind: "run-from-install", consumer: "team" }, pattern: /\bteam\b.*\bEACCES\b/u },
    {
      step: { kind: "resolve-dependencies", consumer: "workspace" },
      pattern: /\bworkspace\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "git", consumer: "audit", arguments: ["commit", "--message", "project"] },
      pattern: /\bcommit --message project\b.*\baudit\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "command", consumer: "audit", script: "upgrade" },
      pattern: /\baudit\b.*\bupgrade\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "read-consumer-file", consumer: "eslint", path: "hone.eslint.mjs" },
      pattern: /\beslint\b.*\bhone\.eslint\.mjs\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "typecheck", consumer: "team", project: "tsconfig.build.json" },
      pattern: /\bteam\b.*\btsconfig\.build\.json\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "lint", consumer: "workspace", directory: "packages/web" },
      pattern: /\bworkspace\b.*\bpackages\/web\b.*\bEACCES\b/u,
    },
    {
      step: { kind: "run-script", consumer: "team", script: "probe.mjs" },
      pattern: /\bteam\b.*\bprobe\.mjs\b.*\bEACCES\b/u,
    },
  ] as const)("names the data of a $step.kind step", ({ step, pattern }) => {
    const text = mapProofFailureToText({
      outcome: {
        outcome: "failed",
        error: { kind: "step-failed", step, fault: { kind: "unconverted", text: "EACCES" } },
      },
    });

    expect(text).toMatch(pattern);
  });

  it.each([
    {
      fault: { kind: "unconverted", text: "socket hang up" },
      pattern: /\bsocket hang up\b/u,
    },
    {
      fault: { kind: "parser-text", parser: "node", text: "EBUSY: resource busy" },
      pattern: /\bEBUSY: resource busy$/u,
    },
    {
      fault: { kind: "path-not-absolute", path: "relative/proof" },
      pattern: /\brelative\/proof\b/u,
    },
    {
      fault: {
        kind: "not-as-expected",
        expectation: {
          exitCode: 1,
          output: [
            { kind: "prose", pattern: /^kept: .+$/u },
            { kind: "exact", text: "verdict: fail" },
          ],
        },
        run: { outcome: "exited", exitCode: 2, output: "unexpected\n" },
      },
      pattern: /\b1\b.*"\^kept: \.\+\$\\nverdict: fail\\n".*\b2\b.*"unexpected\\n"/u,
    },
    {
      fault: {
        kind: "not-as-expected",
        expectation: { exitCode: 1, output: [{ kind: "exact", text: "verdict: fail" }] },
        run: {
          outcome: "not-exited",
          cause: {
            kind: "run-failed",
            failure: {
              kind: "launch-failed",
              parserText: { kind: "parser-text", parser: "node", text: "spawn ENOENT" },
              stdout: "",
              stderr: "",
            },
          },
        },
      },
      pattern: /\b1\b.*"verdict: fail\\n".*\bspawn ENOENT\b/u,
    },
    {
      fault: {
        kind: "did-not-exit",
        cause: {
          kind: "run-failed",
          failure: {
            kind: "launch-failed",
            parserText: { kind: "parser-text", parser: "node", text: "spawn ENOENT" },
            stdout: "",
            stderr: "",
          },
        },
      },
      pattern: /\bspawn ENOENT\b/u,
    },
    {
      fault: { kind: "exited-nonzero", exitCode: 3, output: "lockfile is stale" },
      pattern: /\b3\b.*\blockfile is stale\b/su,
    },
    {
      fault: { kind: "pages-missing", pages: ["rules/first.md", "rules/second.md"] },
      pattern: /\brules\/first\.md\b.*\brules\/second\.md\b/u,
    },
    {
      fault: { kind: "reads-otherwise", expected: "export default [];\n", actual: "empty\n" },
      pattern: /"export default \[\];\\n".*"empty\\n"/u,
    },
    {
      fault: {
        kind: "shipped-files-unexpected",
        sources: 4,
        modules: 7,
        folder: "/scratch/installed",
      },
      pattern: /\b4\b.*\b7\b.*\/scratch\/installed\b/u,
    },
    {
      fault: { kind: "no-shared-root", path: "/other/store", root: "/scratch/audit" },
      pattern: /\/other\/store\b.*\/scratch\/audit\b/u,
    },
    {
      fault: { kind: "outside-root", path: "/other/store", root: "/scratch/audit" },
      pattern: /\/other\/store\b.*\/scratch\/audit\b/u,
    },
    {
      fault: { kind: "arguments-unrecognised", option: "--tarball" },
      pattern: /--tarball\b/u,
    },
    { fault: { kind: "working-directory-unusable" }, pattern: /\/pkg\/package\.json\b/u },
  ] as const)("names the data of a $fault.kind fault", ({ fault, pattern }) => {
    const text = mapProofFailureToText({
      outcome: {
        outcome: "failed",
        error: {
          kind: "step-failed",
          step: { kind: "read-file", file: "/pkg/package.json" },
          fault,
        },
      },
    });

    expect(text).toMatch(pattern);
  });

  it.each([
    {
      fault: {
        kind: "dependency-not-installed",
        name: "zod",
        folder: "/scratch/audit",
        cause: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
      pattern: /\bzod\b.*\/scratch\/audit\b.*\bENOENT\b/u,
    },
    {
      fault: {
        kind: "dependency-manifest-invalid",
        name: "zod",
        folder: "/scratch/audit",
        fault: { kind: "version-unnamed", key: "version" },
      },
      pattern: /\bzod\b.*\/scratch\/audit\b.*\bversion\b/u,
    },
    {
      fault: { kind: "range-not-caret", name: "zod", range: ">=4.4.3" },
      pattern: /\bzod\b.*>=4\.4\.3\b/u,
    },
    {
      fault: {
        kind: "dependency-outside-range",
        name: "zod",
        version: "5.0.0",
        folder: "/scratch/audit",
        range: "^4.4.3",
      },
      pattern: /\bzod\b.*\b5\.0\.0\b.*\/scratch\/audit\b.*\^4\.4\.3\b/u,
    },
  ] as const)("names the data of a $fault.kind dependency fault", ({ fault, pattern }) => {
    const text = mapProofFailureToText({
      outcome: {
        outcome: "failed",
        error: {
          kind: "step-failed",
          step: { kind: "resolve-dependencies", consumer: "audit" },
          fault,
        },
      },
    });

    expect(text).toMatch(pattern);
  });

  it.each([
    {
      fault: { kind: "parser-text", parser: "json", text: "Unexpected token }" },
      pattern: /\bUnexpected token \}/u,
    },
    { fault: { kind: "loader-pin-missing", loader: "jiti" }, pattern: /\bjiti\b/u },
    {
      fault: { kind: "peer-pin-missing", pinName: "eslint-9", peer: "eslint" },
      pattern: /\beslint-9\b.*\beslint\b/u,
    },
    {
      fault: {
        kind: "pin-not-an-alias",
        pinName: "eslint-9",
        pin: "9.39.5",
        peer: "eslint",
      },
      pattern: /\beslint-9\b.*\b9\.39\.5\b.*\beslint\b/u,
    },
    { fault: { kind: "peer-undeclared", peer: "oxlint" }, pattern: /\boxlint\b/u },
    {
      fault: { kind: "pin-sections-unread", fields: ["devDependencies", "peerDependencies"] },
      pattern: /\bdevDependencies\b.*\bpeerDependencies\b/u,
    },
    {
      fault: { kind: "package-manager-unpinned", key: "packageManager" },
      pattern: /\bpackageManager\b/u,
    },
    {
      fault: { kind: "release-age-unset", key: "minimumReleaseAge" },
      pattern: /\bminimumReleaseAge\b/u,
    },
    { fault: { kind: "version-unnamed", key: "version" }, pattern: /\bversion\b/u },
  ] as const)("names the data of a $fault.kind manifest fault", ({ fault, pattern }) => {
    const text = mapProofFailureToText({
      outcome: {
        outcome: "failed",
        error: {
          kind: "step-failed",
          step: { kind: "read-file", file: "/pkg/package.json" },
          fault: { kind: "manifest-invalid", fault },
        },
      },
    });

    expect(text).toMatch(pattern);
  });

  it.each([
    {
      cause: { kind: "directory-not-absolute", directory: "scratch/audit" },
      pattern: /\bscratch\/audit\b/u,
    },
    {
      cause: {
        kind: "run-failed",
        failure: {
          kind: "launch-failed",
          parserText: { kind: "parser-text", parser: "node", text: "spawn ENOENT" },
          stdout: "",
          stderr: "",
        },
      },
      pattern: /\bspawn ENOENT\b/u,
    },
  ] as const)("names the data of a $cause.kind cause", ({ cause, pattern }) => {
    const text = mapProofFailureToText({
      outcome: {
        outcome: "failed",
        error: {
          kind: "step-failed",
          step: { kind: "command", consumer: "audit", script: "check" },
          fault: { kind: "did-not-exit", cause },
        },
      },
    });

    expect(text).toMatch(pattern);
  });

  it.each([
    {
      error: {
        kind: "step-failed",
        step: { kind: "install-tarball", consumer: "audit" },
        fault: { kind: "exited-nonzero", exitCode: 3, output: "lockfile is stale" },
      },
      pattern: /\baudit\b.*\b3\b.*\blockfile is stale\b/su,
    },
    {
      error: {
        kind: "pack-failed",
        failure: { kind: "tarballs-not-one", destination: "/scratch/pack", count: 2 },
      },
      pattern: /\b2\b.*\/scratch\/pack\b/su,
    },
  ] as const)("names the data of a $error.kind failure", ({ error, pattern }) => {
    const text = mapProofFailureToText({ outcome: { outcome: "failed", error } });

    expect(text).toMatch(pattern);
  });

  it("prints a line for an ok outcome", () => {
    const text = mapProofFailureToText({ outcome: { outcome: "ok", value: null } });

    expect(text).toMatch(/\S/u);
  });
});

describe("mapProofPassToText", () => {
  it.each([
    {
      pass: {
        kind: "as-expected",
        step: { kind: "command", consumer: "audit", script: "check" },
        exitCode: 1,
      },
      pattern: /\baudit\b.*\bcheck\b.*\b1\b/u,
    },
    {
      pass: {
        kind: "reads-as-expected",
        step: { kind: "read-consumer-file", consumer: "eslint", path: "hone.eslint.mjs" },
      },
      pattern: /\beslint\b.*\bhone\.eslint\.mjs\b/u,
    },
    { pass: { kind: "ships-no-source", consumer: "team" }, pattern: /\bteam\b/u },
    {
      pass: { kind: "runs-from", consumer: "team", location: "/scratch/installed" },
      pattern: /\bteam\b.*\/scratch\/installed\b/u,
    },
    {
      pass: {
        kind: "resolves-dependencies",
        consumer: "workspace",
        resolved: [
          { name: "zod", version: "4.4.3" },
          { name: "yaml", version: "2.8.1" },
        ],
      },
      pattern: /\bworkspace\b.*\bzod\b.*\b4\.4\.3\b.*\byaml\b.*\b2\.8\.1\b/u,
    },
  ] as const)("names the data of a $pass.kind pass", ({ pattern, pass }) => {
    const text = mapProofPassToText({ pass });

    expect(text).toMatch(pattern);
  });
});
