import type {
  LayerListEntry,
  LayersObjectForm,
} from "../../../domain/records/upgrade/layers-mapping.ts";
import type { FieldRefused } from "../../../domain/report/field-refused.ts";

export type DocumentEntry = readonly [string, unknown];

export type LayersObjectFormReading =
  | { readonly kind: "not-object-form" }
  | { readonly kind: "malformed"; readonly fields: readonly FieldRefused[] }
  | {
      readonly kind: "object-form";
      readonly layers: LayersObjectForm;
      readonly entries: readonly DocumentEntry[];
    };

export type LayersObjectFormPort = {
  readonly read: (document: unknown) => LayersObjectFormReading;
  readonly write: (request: {
    readonly entries: readonly DocumentEntry[];
    readonly layers: readonly LayerListEntry[];
  }) => readonly DocumentEntry[];
};
