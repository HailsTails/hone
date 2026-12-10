import { z } from "zod";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import { channelOf, mapTagsToRankedReleases } from "../release/release-version.ts";

const COMMAND = "baseline-releases";

const USAGE = `usage: ${COMMAND} <git tag list>\n`;

const baselineReleasesArgumentsSchema = z.tuple([z.string()]);

export const mapTagsToBaselineReleaseTags = (request: {
  readonly tags: readonly string[];
}): readonly string[] =>
  mapTagsToRankedReleases({ tags: request.tags })
    .filter((release) => channelOf({ version: release.version }) === "stable")
    .map((release) => release.tag);

export const runBaselineReleases = (request: { readonly process: ProcessPort }): void => {
  const parsed = baselineReleasesArgumentsSchema.safeParse(request.process.arguments);
  if (!parsed.success) {
    request.process.writeError({ text: USAGE });
    request.process.exitWith({ code: 2 });
    return;
  }
  const [tagList] = parsed.data;
  const tags = mapTagsToBaselineReleaseTags({
    tags: tagList.split("\n").filter((tag) => tag !== ""),
  });
  request.process.writeOut({ text: tags.map((tag) => `${tag}\n`).join("") });
  request.process.exitWith({ code: 0 });
};
