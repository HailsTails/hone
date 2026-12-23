import { z } from "zod";

import { PEER_KINDS } from "../../../../domain/runner/runner-failure-types.ts";
import type { PeerKind, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import {
  eslintTextSchema,
  nodeTextSchema,
  unconvertedTextSchema,
} from "../child-measurement/passed-on-text-schema.ts";
import { pieceFaultSchema } from "./piece-fault-schema.ts";
import { runnerOutputFaultSchema } from "./runner-output-fault-schema.ts";
import {
  settingKindUndeclaredSchema,
  settingKindUnknownSchema,
  settingUndeclaredSchema,
} from "./setting-read-failure-schema.ts";
import { teamConfigFaultSchema } from "./team-config-fault-schema.ts";
import { toolFaultSchema } from "./tool-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

export const diskTextFaultSchema = z.union([
  nodeTextSchema,
  z.strictObject({ kind: z.literal("not-a-file"), path: z.string() }),
]);

export const peerKindSchema = z.enum(PEER_KINDS);

const unavailablePeerSchema = z
  .object({
    packageName: z.string(),
    peer: peerKindSchema,
    supported: z.string(),
    found: z.discriminatedUnion("state", [
      z.object({ state: z.literal("not-installed") }).readonly(),
      z.object({ state: z.literal("installed"), version: z.string() }).readonly(),
      z
        .object({
          state: z.literal("unloadable"),
          cause: z.union([
            nodeTextSchema,
            unconvertedTextSchema,
            z.strictObject({ kind: z.literal("manifest-invalid") }),
            z.strictObject({
              kind: z.literal("package-unlocatable"),
              url: z.string(),
              detail: z.string(),
            }),
          ]),
        })
        .readonly(),
    ]),
  })
  .readonly();

export const runnerFailureSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("piece-invalid"), pieceRoot: z.string(), detail: pieceFaultSchema })
    .readonly(),
  settingUndeclaredSchema,
  settingKindUndeclaredSchema,
  settingKindUnknownSchema,
  z
    .object({ kind: z.literal("pieces-on-old-entry"), pieceRoots: z.array(z.string()).readonly() })
    .readonly(),
  z
    .object({
      kind: z.literal("pieces-on-old-names"),
      pieces: z
        .array(
          z
            .object({
              pieceRoot: z.string(),
              renamed: z
                .array(z.object({ old: z.string(), current: z.string() }).readonly())
                .readonly(),
            })
            .readonly(),
        )
        .readonly(),
    })
    .readonly(),
  z.object({ kind: z.literal("tool-failed"), detail: toolFaultSchema }).readonly(),
  z
    .object({
      kind: z.literal("file-unreadable"),
      file: repoPathSchema,
      detail: diskTextFaultSchema,
    })
    .readonly(),
  z.object({ kind: z.literal("plugin-conflict"), detail: eslintTextSchema }).readonly(),
  z.object({ kind: z.literal("team-config-unloadable"), detail: teamConfigFaultSchema }).readonly(),
  z
    .object({ kind: z.literal("runner-invalid-output"), detail: runnerOutputFaultSchema })
    .readonly(),
  z
    .object({ kind: z.literal("file-unparseable"), file: repoPathSchema, detail: z.string() })
    .readonly(),
  z
    .object({
      kind: z.literal("toolchain-unavailable"),
      peers: z.tuple([unavailablePeerSchema], unavailablePeerSchema).readonly(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("toolchain-shadowed"),
      packageName: z.string(),
      location: z.string(),
      installRoot: z.string(),
    })
    .readonly(),
]);

export const runnerFailuresSchema = z.tuple([runnerFailureSchema], runnerFailureSchema).readonly();

export const isPeerKindSchemaEqual: Equal<z.output<typeof peerKindSchema>, PeerKind> = true;

export const isRunnerFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof runnerFailureSchema>>,
  RunnerFailure
> = true;
