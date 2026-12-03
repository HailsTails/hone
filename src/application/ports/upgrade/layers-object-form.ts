import type {
  LayerListEntry,
  LayersObjectForm,
} from "../../../domain/records/upgrade/layers-mapping.ts";

export type LayersObjectFormReading =
  | { readonly kind: "not-object-form" }
  | { readonly kind: "malformed"; readonly detail: string }
  | {
      readonly kind: "object-form";
      readonly layers: LayersObjectForm;
      readonly document: Readonly<Record<string, unknown>>;
    };

export type LayersObjectFormPort = {
  readonly read: (document: unknown) => LayersObjectFormReading;
  readonly write: (request: {
    readonly document: Readonly<Record<string, unknown>>;
    readonly layers: readonly LayerListEntry[];
  }) => Readonly<Record<string, unknown>>;
};
