export type ConformBatch<Check> = readonly [Check, ...Check[]];

export const createConformBatches = <Check>(request: {
  readonly checks: readonly Check[];
  readonly key: (check: Check) => string;
}): readonly ConformBatch<Check>[] =>
  request.checks.reduce<readonly ConformBatch<Check>[]>((batches, next) => {
    const open = batches.findIndex((batch) =>
      batch.every((check) => request.key(check) !== request.key(next)),
    );
    return open === -1
      ? [...batches, [next]]
      : batches.map((batch, index): ConformBatch<Check> =>
          index === open ? [...batch, next] : batch,
        );
  }, []);
