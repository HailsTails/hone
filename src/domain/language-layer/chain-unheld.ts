export type ChainUnheld = {
  readonly kind: "chain-unheld";
  readonly name: string;
  readonly closest: readonly string[];
};
