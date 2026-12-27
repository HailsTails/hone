import type { LocatedPieceFile } from "../../../application/ports/rule-set/rule-set-files.ts";
import type { DisciplineFile } from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { HeldResult, RuleSetFiles } from "./rule-set-files.ts";

const readOnce = <File>(request: {
  readonly held: Map<string, HeldResult<File>>;
  readonly key: string;
  readonly read: () => HeldResult<File>;
}): HeldResult<File> => {
  const earlier = request.held.get(request.key);
  if (earlier !== undefined) {
    return earlier;
  }
  const read = request.read();
  request.held.set(request.key, read);
  return read;
};

export const createCachedRuleSetFiles = (request: {
  readonly ruleSetFiles: RuleSetFiles;
}): RuleSetFiles => {
  const disciplines = new Map<string, HeldResult<DisciplineFile>>();
  const pieces = new Map<string, HeldResult<LocatedPieceFile>>();
  return {
    discipline: (read) =>
      readOnce({
        held: disciplines,
        key: [read.ruleSetRoot, read.discipline].join("\0"),
        read: () => request.ruleSetFiles.discipline(read),
      }),
    piece: (read) =>
      readOnce({
        held: pieces,
        key: [read.ruleSetRoot, read.discipline.id, read.mechanism].join("\0"),
        read: () => request.ruleSetFiles.piece(read),
      }),
    checks: request.ruleSetFiles.checks,
    runner: request.ruleSetFiles.runner,
  };
};
