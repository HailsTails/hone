import { assert, describe, expect, it, vi } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import type { runConfiguredOxlint } from "../toolchain/configured-oxlint.ts";
import { runOxlintByFolder } from "./folder-measurement.ts";

const SHARED = {
  cli: "/oxlint",
  folder: absolutePathSchema.parse("/repo"),
  repoRoot: absolutePathSchema.parse("/repo"),
  config: ".oxlintrc.json",
  projection: "hone.oxlint.json",
  disableConfiguration: "/install/disables.json",
};

const NAMES = { kind: "native", id: "unicorn/filename-case", options: ["kebab"] } as const;

describe("runOxlintByFolder", () => {
  it("measures once, with the rules as given, when no rule has folder options", () => {
    const paths = { page: "page.ts" };
    assert(areRepoPaths(paths));
    const sources = [{ file: paths.page, fileName: "page.ts", source: "page" }];
    const included = { state: "included", linted: ["page.ts"], sites: [], disables: [] } as const;
    const configured = vi
      .fn<typeof runConfiguredOxlint>()
      .mockReturnValue({ outcome: "ok", value: included });

    const measured = runOxlintByFolder({ ...SHARED, configured, rules: [NAMES], sources });

    expect(measured).toEqual({ outcome: "ok", value: { sources, observed: included } });
    expect(configured).toHaveBeenCalledExactlyOnceWith({ ...SHARED, rules: [NAMES], sources });
  });

  it("measures each folder's files with its options, and places each finding in the joined sources", () => {
    const paths = { ui: "ui", page: "page.ts", button: "ui/button.ts", server: "server.ts" };
    assert(areRepoPaths(paths));
    const page = { file: paths.page, fileName: "page.ts", source: "page" };
    const button = { file: paths.button, fileName: "ui/button.ts", source: "button" };
    const server = { file: paths.server, fileName: "server.ts", source: "server" };
    const rule = { ...NAMES, folderOptions: [{ folder: paths.ui, options: ["pascal"] }] };
    const site = { rule: "unicorn/filename-case", line: 1, column: 1, index: 0, spanText: "page" };
    const configured = vi
      .fn<typeof runConfiguredOxlint>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: {
          state: "included",
          linted: ["page.ts", "server.ts"],
          sites: [{ ...site, index: 1 }],
          disables: [{ fileName: "page.ts", line: 3, text: "page disable" }],
        },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: {
          state: "included",
          linted: ["ui/button.ts"],
          sites: [site],
          disables: [{ fileName: "ui/button.ts", line: 4, text: "button disable" }],
        },
      });

    const measured = runOxlintByFolder({
      ...SHARED,
      configured,
      rules: [rule],
      sources: [page, button, server],
    });

    expect(measured).toEqual({
      outcome: "ok",
      value: {
        sources: [page, server, button],
        observed: {
          state: "included",
          linted: ["page.ts", "server.ts", "ui/button.ts"],
          sites: [
            { ...site, index: 1 },
            { ...site, index: 2 },
          ],
          disables: [
            { fileName: "page.ts", line: 3, text: "page disable" },
            { fileName: "ui/button.ts", line: 4, text: "button disable" },
          ],
        },
      },
    });
    expect(configured).toHaveBeenNthCalledWith(1, {
      ...SHARED,
      rules: [rule],
      sources: [page, server],
    });
    expect(configured).toHaveBeenNthCalledWith(2, {
      ...SHARED,
      rules: [{ ...rule, options: ["pascal"] }],
      sources: [button],
    });
  });

  it("stops at a projection the adopter's configuration leaves out", () => {
    const paths = { ui: "ui", page: "page.ts", button: "ui/button.ts" };
    assert(areRepoPaths(paths));
    const overriding = { files: ["page.ts"], rules: ["unicorn/filename-case"] };
    const configured = vi
      .fn<typeof runConfiguredOxlint>()
      .mockReturnValue({ outcome: "ok", value: { state: "not-included", overriding } });

    const measured = runOxlintByFolder({
      ...SHARED,
      configured,
      rules: [{ ...NAMES, folderOptions: [{ folder: paths.ui, options: ["pascal"] }] }],
      sources: [
        { file: paths.page, fileName: "page.ts", source: "page" },
        { file: paths.button, fileName: "ui/button.ts", source: "button" },
      ],
    });

    assert(measured.outcome === "ok");
    expect(measured.value.observed).toEqual({ state: "not-included", overriding });
    expect(configured).toHaveBeenCalledTimes(1);
  });

  it("fails as the second folder's measurement does", () => {
    const paths = { ui: "ui", page: "page.ts", button: "ui/button.ts" };
    assert(areRepoPaths(paths));
    const failure = {
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "oxlint-listed-files-unlinted" } },
    } as const;
    const configured = vi
      .fn<typeof runConfiguredOxlint>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { state: "included", linted: ["page.ts"], sites: [], disables: [] },
      })
      .mockReturnValueOnce(failure);

    const measured = runOxlintByFolder({
      ...SHARED,
      configured,
      rules: [{ ...NAMES, folderOptions: [{ folder: paths.ui, options: ["pascal"] }] }],
      sources: [
        { file: paths.page, fileName: "page.ts", source: "page" },
        { file: paths.button, fileName: "ui/button.ts", source: "button" },
      ],
    });

    expect(measured).toEqual(failure);
  });
});
