import type { Result } from "../result.ts";

type ResolvedEntries<Entries extends readonly unknown[], Value> = {
  readonly [Position in keyof Entries]: Value;
};

const hasResolvedEntries = <Entries extends readonly unknown[], Resolved>(
  entries: Entries,
  values: readonly Resolved[],
): values is ResolvedEntries<Entries, Resolved> => entries.length === values.length;

export const everyOk = <Entry, Resolved, Failure, const Entries extends readonly Entry[]>(request: {
  readonly entries: Entries & readonly Entry[];
  readonly resolve: (entry: Entry) => Result<Resolved, Failure>;
}): Result<ResolvedEntries<Entries, Resolved>, Failure> => {
  const entries = Array.from<Entry>(request.entries);
  const resolution = entries.reduce<Result<readonly Resolved[], Failure>>(
    (previous, entry) => {
      if (previous.outcome === "failed") return previous;
      const resolved = request.resolve(entry);
      return resolved.outcome === "failed"
        ? resolved
        : { outcome: "ok", value: [...previous.value, resolved.value] };
    },
    { outcome: "ok", value: [] },
  );
  if (resolution.outcome === "failed") return resolution;
  if (!hasResolvedEntries(request.entries, resolution.value)) {
    throw new RangeError("The entries changed while resolving their values");
  }
  return { outcome: "ok", value: resolution.value };
};
