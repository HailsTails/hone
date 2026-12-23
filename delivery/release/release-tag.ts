import { z } from "zod";

import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { Result } from "../../src/domain/result.ts";
import { mapRemoteTagLinesToTags, type RemoteTagsRefusal } from "./release-state.ts";
import { mapReleaseTagRefusalToText } from "./release-tag-refusal-text.ts";

type ReleaseTagRequest = {
  readonly tag: string;
  readonly commit: string;
  readonly remoteTags: string;
};

export type ReleaseTagRefusal =
  | RemoteTagsRefusal
  | { readonly kind: "tag-absent"; readonly tag: string }
  | {
      readonly kind: "tag-names-other-commit";
      readonly tag: string;
      readonly tagCommit: string;
      readonly commit: string;
    };

const COMMAND = "release-tag";

const USAGE = `usage: ${COMMAND} <tag> <commit> <git ls-remote tags>\n`;

const releaseTagArgumentsSchema = z.tuple([z.string().min(1), z.string().min(1), z.string()]);

export const createConfirmedTag = (
  request: ReleaseTagRequest,
): Result<string, ReleaseTagRefusal> => {
  const remoteTags = mapRemoteTagLinesToTags({ remoteTags: request.remoteTags });
  if (remoteTags.outcome === "failed") {
    return remoteTags;
  }
  const existing = remoteTags.value.find((remoteTag) => remoteTag.name === request.tag);
  if (existing === undefined) {
    return { outcome: "failed", error: { kind: "tag-absent", tag: request.tag } };
  }
  return existing.commit === request.commit
    ? { outcome: "ok", value: request.tag }
    : {
        outcome: "failed",
        error: {
          kind: "tag-names-other-commit",
          tag: request.tag,
          tagCommit: existing.commit,
          commit: request.commit,
        },
      };
};

export const runReleaseTag = (request: { readonly process: ProcessPort }): void => {
  const parsed = releaseTagArgumentsSchema.safeParse(request.process.arguments);
  if (!parsed.success) {
    request.process.writeError({ text: USAGE });
    request.process.exitWith({ code: 2 });
    return;
  }
  const [tag, commit, remoteTags] = parsed.data;
  const confirmed = createConfirmedTag({ tag, commit, remoteTags });
  if (confirmed.outcome === "failed") {
    request.process.writeError({
      text: `${COMMAND}: ${mapReleaseTagRefusalToText({ refusal: confirmed.error })}\n`,
    });
    request.process.exitWith({ code: 1 });
    return;
  }
  request.process.writeError({
    text: `${COMMAND}: the remote's tag ${confirmed.value} names this run's commit, so the release is recorded where it was built.\n`,
  });
  request.process.exitWith({ code: 0 });
};
