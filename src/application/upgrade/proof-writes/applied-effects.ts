import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { Result } from "../../../domain/result.ts";
import type { DirectoryPort } from "../../ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../../ports/file-system/directory-removal-port.ts";
import type { FileCreationPort } from "../../ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type {
  AppliedEffect,
  AppliedInOrder,
  EffectsApplied,
  FailedEffect,
  ProofEffect,
  ProofEffects,
  RemovalEffect,
  RemovalEffects,
  RemovalsApplied,
  SettledRemoval,
  StoppedEffect,
} from "../../ports/upgrade/proof-effect.ts";
import type {
  ProofWrite,
  Unrestored,
  UnrestoredDetail,
} from "../../ports/upgrade/proof-outcome.ts";

export type EffectPorts = {
  readonly fileText: Pick<FileTextPort, "write">;
  readonly fileCreation: FileCreationPort;
  readonly fileRemoval: FileRemovalPort;
  readonly directory: DirectoryPort;
  readonly directoryRemoval: DirectoryRemovalPort;
};

type PortAnswer = Result<unknown, { readonly detail: string }>;

type EffectAnswer<Effect> = Result<AppliedEffect<Effect>, FailedEffect<Effect>>;

const mapAnswerToEffect = <Effect>(request: {
  readonly effect: Effect;
  readonly answer: PortAnswer;
}): EffectAnswer<Effect> =>
  request.answer.outcome === "ok"
    ? { outcome: "ok", value: { effect: request.effect, outcome: "applied" } }
    : {
        outcome: "failed",
        error: { effect: request.effect, outcome: "failed", detail: request.answer.error.detail },
      };

const createFile = (request: {
  readonly ports: EffectPorts;
  readonly effect: Extract<ProofEffect, { readonly kind: "create-file" }>;
}): Result<AppliedEffect<ProofEffect>, StoppedEffect> => {
  const { ports, effect } = request;
  const created = ports.fileCreation.createNew({ path: effect.path, text: effect.text });
  if (created.outcome === "ok") {
    return { outcome: "ok", value: { effect, outcome: "applied" } };
  }
  return created.error.kind === "already-exists"
    ? { outcome: "failed", error: { effect, outcome: "already-exists" } }
    : { outcome: "failed", error: { effect, outcome: "failed", detail: created.error.detail } };
};

const applyWrite = (request: {
  readonly ports: EffectPorts;
  readonly effect: ProofEffect;
}): Result<AppliedEffect<ProofEffect>, StoppedEffect> => {
  const { ports, effect } = request;
  switch (effect.kind) {
    case "create-directory":
      return mapAnswerToEffect({ effect, answer: ports.directory.create({ path: effect.path }) });
    case "create-file":
      return createFile({ ports, effect });
    case "replace-file":
      return mapAnswerToEffect({
        effect,
        answer: ports.fileText.write({ path: effect.path, text: effect.text }),
      });
    case "remove-restorable-file":
      return mapAnswerToEffect({ effect, answer: ports.fileRemoval.remove({ path: effect.path }) });
  }
};

const removeIfEmpty = (request: {
  readonly ports: EffectPorts;
  readonly effect: Extract<RemovalEffect, { readonly kind: "remove-directory-if-empty" }>;
}): Result<SettledRemoval, FailedEffect<RemovalEffect>> => {
  const { ports, effect } = request;
  const listing = ports.directory.list({ path: effect.path });
  if (listing.outcome === "failed") {
    return {
      outcome: "failed",
      error: { effect, outcome: "failed", detail: listing.error.detail },
    };
  }
  return listing.value.length > 0
    ? { outcome: "ok", value: { effect, outcome: "kept" } }
    : mapAnswerToEffect({
        effect,
        answer: ports.directoryRemoval.removeEmpty({ path: effect.path }),
      });
};

const applyRemoval = (request: {
  readonly ports: EffectPorts;
  readonly effect: RemovalEffect;
}): Result<SettledRemoval, FailedEffect<RemovalEffect>> => {
  const { ports, effect } = request;
  switch (effect.kind) {
    case "remove-file":
      return mapAnswerToEffect({ effect, answer: ports.fileRemoval.remove({ path: effect.path }) });
    case "remove-directory-if-empty":
      return removeIfEmpty({ ports, effect });
  }
};

type EffectAttempt<Effect, Settled, Stopped> = {
  readonly ports: EffectPorts;
  readonly attempt: (request: {
    readonly ports: EffectPorts;
    readonly effect: Effect;
  }) => Result<Settled, Stopped>;
};

const attemptEffect = <Effect, Settled, Stopped>(
  request: EffectAttempt<Effect, Settled, Stopped> & { readonly effect: Effect },
): Result<Settled, Stopped | FailedEffect<Effect>> => {
  const { ports, attempt, effect } = request;
  try {
    return attempt({ ports, effect });
  } catch (thrown: unknown) {
    return {
      outcome: "failed",
      error: { effect, outcome: "failed", detail: failureDetailOf({ thrown }) },
    };
  }
};

const applyInOrder = <Effect, Settled, Stopped>(
  request: EffectAttempt<Effect, Settled, Stopped> & {
    readonly effects: readonly Effect[];
    readonly settled: readonly Settled[];
  },
): AppliedInOrder<Settled, Stopped | FailedEffect<Effect>> => {
  const [effect, ...rest] = request.effects;
  if (effect === undefined) {
    return { outcome: "all-applied", settled: request.settled };
  }
  const answer = attemptEffect({ ...request, effect });
  return answer.outcome === "ok"
    ? applyInOrder({ ...request, effects: rest, settled: [...request.settled, answer.value] })
    : { outcome: "stopped", settled: request.settled, stopped: answer.error };
};

export const applyEffects = (request: {
  readonly ports: EffectPorts;
  readonly effects: readonly ProofEffect[];
}): EffectsApplied => applyInOrder({ ...request, attempt: applyWrite, settled: [] });

export const applyRemovals = (request: {
  readonly ports: EffectPorts;
  readonly effects: readonly RemovalEffect[];
}): RemovalsApplied => applyInOrder({ ...request, attempt: applyRemoval, settled: [] });

const mapAnswerToDetail = (request: {
  readonly answer: PortAnswer;
}): UnrestoredDetail | undefined =>
  request.answer.outcome === "ok"
    ? undefined
    : { kind: "undo-failed", detail: request.answer.error.detail };

const restoreRemovedFile = (request: {
  readonly ports: EffectPorts;
  readonly write: Extract<ProofWrite, { readonly kind: "file-removed" }>;
}): UnrestoredDetail => {
  const { ports, write } = request;
  const created = ports.fileCreation.createNew({ path: write.path, text: write.original });
  if (created.outcome === "ok") {
    return { kind: "text-alone-restored" };
  }
  return created.error.kind === "already-exists"
    ? { kind: "path-exists" }
    : { kind: "undo-failed", detail: created.error.detail };
};

const undoWrite = (request: {
  readonly ports: EffectPorts;
  readonly write: ProofWrite;
}): UnrestoredDetail | undefined => {
  const { ports, write } = request;
  switch (write.kind) {
    case "directory-created":
      return mapAnswerToDetail({
        answer: ports.directoryRemoval.removeEmpty({ path: write.path }),
      });
    case "file-created":
      return mapAnswerToDetail({ answer: ports.fileRemoval.remove({ path: write.path }) });
    case "file-replaced":
      return mapAnswerToDetail({
        answer: ports.fileText.write({ path: write.path, text: write.original }),
      });
    case "file-removed":
      return restoreRemovedFile({ ports, write });
    case "broken-link-removed":
      return { kind: "link-lost" };
  }
};

const attemptUndo = (request: {
  readonly ports: EffectPorts;
  readonly write: ProofWrite;
}): UnrestoredDetail | undefined => {
  try {
    return undoWrite(request);
  } catch (thrown: unknown) {
    return { kind: "undo-failed", detail: failureDetailOf({ thrown }) };
  }
};

const listWritesToUndo = (request: {
  readonly latestFirst: readonly ProofWrite[];
}): readonly ProofWrite[] => {
  const { latestFirst } = request;
  return latestFirst.filter((write) => {
    const earliest = latestFirst.findLast(({ path }) => path === write.path);
    if (earliest?.kind !== "file-created") {
      return true;
    }
    const latest = latestFirst.find(({ path }) => path === write.path);
    return write === earliest && latest?.kind !== "file-removed";
  });
};

const undoInOrder = (request: {
  readonly ports: EffectPorts;
  readonly latestFirst: readonly ProofWrite[];
  readonly unrestored: readonly Unrestored[];
}): readonly Unrestored[] => {
  const { ports, latestFirst, unrestored } = request;
  const [write, ...older] = latestFirst;
  if (write === undefined) {
    return unrestored;
  }
  const detail = attemptUndo({ ports, write });
  return undoInOrder({
    ports,
    latestFirst:
      detail === undefined || detail.kind === "text-alone-restored"
        ? older
        : older.filter(({ path }) => path !== write.path),
    unrestored:
      detail === undefined
        ? unrestored
        : [...unrestored, { written: write.kind, path: write.path, detail }],
  });
};

export const undoWrites = (request: {
  readonly ports: EffectPorts;
  readonly writes: readonly ProofWrite[];
}): readonly Unrestored[] =>
  undoInOrder({
    ports: request.ports,
    latestFirst: listWritesToUndo({ latestFirst: request.writes }),
    unrestored: [],
  });

export const createProofEffects = (ports: EffectPorts): ProofEffects & RemovalEffects => ({
  apply: ({ effects }) => applyEffects({ ports, effects }),
  remove: ({ effects }) => applyRemovals({ ports, effects }),
  undo: ({ writes }) => undoWrites({ ports, writes }),
});
