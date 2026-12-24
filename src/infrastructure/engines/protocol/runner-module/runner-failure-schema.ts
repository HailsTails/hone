import { z } from "zod";

import { CHECK_SETTING_KINDS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import { PEER_KINDS } from "../../../../domain/runner/runner-failure-types.ts";
import type { PeerKind, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { checkAddressSchema } from "./check-address-schema.ts";
import type { Equal } from "./type-equality.ts";

export const peerKindSchema = z.enum(PEER_KINDS);

const unavailablePeerSchema = z
  .object({
    packageName: z.string(),
    peer: peerKindSchema,
    supported: z.string(),
    found: z.discriminatedUnion("state", [
      z.object({ state: z.literal("not-installed") }).readonly(),
      z.object({ state: z.literal("installed"), version: z.string() }).readonly(),
      z.object({ state: z.literal("unloadable"), detail: z.string() }).readonly(),
    ]),
  })
  .readonly();

export const runnerFailureSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("piece-invalid"), pieceRoot: z.string(), detail: z.string() })
    .readonly(),
  z
    .object({
      kind: z.literal("setting-undeclared"),
      pieceRoot: z.string(),
      check: checkAddressSchema,
      settingKind: z.enum(CHECK_SETTING_KINDS),
      setting: z.string(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setting-kind-undeclared"),
      pieceRoot: z.string(),
      check: checkAddressSchema,
      settingKind: z.enum(CHECK_SETTING_KINDS),
      setting: z.string(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("setting-kind-unknown"),
      pieceRoot: z.string(),
      check: checkAddressSchema,
      setting: z.string(),
    })
    .readonly(),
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
  z.object({ kind: z.literal("tool-failed"), detail: z.string() }).readonly(),
  z
    .object({ kind: z.literal("file-unreadable"), file: repoPathSchema, detail: z.string() })
    .readonly(),
  z.object({ kind: z.literal("plugin-conflict"), detail: z.string() }).readonly(),
  z.object({ kind: z.literal("team-config-unloadable"), detail: z.string() }).readonly(),
  z.object({ kind: z.literal("runner-invalid-output"), detail: z.string() }).readonly(),
  z.object({ kind: z.literal("case-alongside-unsupported"), caseName: z.string() }).readonly(),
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
  z.output<typeof runnerFailureSchema>,
  RunnerFailure
> = true;
