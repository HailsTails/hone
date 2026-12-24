import type { Result } from "../domain/result.ts";

type ShippedEditionAddresses = { readonly "3": "name-off-its-casing#naming-convention" };

export type ShippedEditions<Rule> = {
  readonly [Edition in keyof ShippedEditionAddresses]: {
    readonly rules: { readonly [Address in ShippedEditionAddresses[Edition]]: Rule };
  };
};

export type BuiltEditions<Rule> = Readonly<
  Record<string, { readonly rules: Readonly<Record<string, Rule>> }>
>;

export const mapBuiltEditionsToShipped = <Rule>(request: {
  readonly editions: BuiltEditions<Rule>;
}): Result<ShippedEditions<Rule>, string> => {
  const built = Object.entries(request.editions).flatMap(([edition, { rules }]) =>
    Object.keys(rules).map((address) => `${address} at edition ${edition}`),
  );
  const naming = request.editions["3"]?.rules["name-off-its-casing#naming-convention"];
  return naming === undefined || built.length !== 1
    ? {
        outcome: "failed",
        error: `the pieces map editions Hone's editions export does not declare: ${built.join(", ")}`,
      }
    : {
        outcome: "ok",
        value: { "3": { rules: { "name-off-its-casing#naming-convention": naming } } },
      };
};
