type Kinded = { readonly kind: string };

type NoWording = { readonly [Key in never]: never };

export type FailureFieldsTable<Failure extends Kinded, Wording = NoWording> = {
  readonly [Kind in Failure["kind"]]: (
    request: Wording & { readonly failure: Extract<Failure, { readonly kind: Kind }> },
  ) => readonly string[];
};

export const mapFailureToFields = <
  Failure extends Kinded,
  Wording,
  Kind extends Failure["kind"],
>(request: {
  readonly table: FailureFieldsTable<Failure, Wording>;
  readonly wording: Wording & {
    readonly failure: Extract<Failure, { readonly kind: Kind }> & { readonly kind: Kind };
  };
}): readonly string[] => {
  const mapKindToFields: FailureFieldsTable<Failure, Wording>[Kind] =
    request.table[request.wording.failure.kind];
  return mapKindToFields(request.wording);
};

export const mapFailureToText = <
  Failure extends Kinded,
  Wording,
  Kind extends Failure["kind"],
>(request: {
  readonly table: FailureFieldsTable<Failure, Wording>;
  readonly wording: Wording & {
    readonly failure: Extract<Failure, { readonly kind: Kind }> & { readonly kind: Kind };
  };
}): string => mapFailureToFields(request).join(" ");
