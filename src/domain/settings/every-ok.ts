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
  const values: Resolved[] = [];
  for (const entry of request.entries) {
    const resolved = request.resolve(entry);
    if (resolved.outcome === "failed") return resolved;
    values.push(resolved.value);
  }
  if (!hasResolvedEntries(request.entries, values)) {
    throw new RangeError("The entries changed while resolving their values");
  }
  return { outcome: "ok", value: values };
};
