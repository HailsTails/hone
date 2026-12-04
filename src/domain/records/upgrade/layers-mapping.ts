import type { LayerRole } from "../../settings/conventions.ts";

export const OBJECT_FORM_ROLES = ["domain", "application", "adapters"] as const;

type ObjectFormRole = (typeof OBJECT_FORM_ROLES)[number];

export type LayersObjectForm = Readonly<Partial<Record<ObjectFormRole, readonly string[]>>>;

export type LayerListEntry = {
  readonly name: string;
  readonly role: LayerRole;
  readonly folders: readonly string[];
};

export const mapLayerFoldersToLayers = (layers: LayersObjectForm): readonly LayerListEntry[] =>
  OBJECT_FORM_ROLES.flatMap((role): readonly LayerListEntry[] => {
    const folders = layers[role];
    return folders === undefined || folders.length === 0 ? [] : [{ name: role, role, folders }];
  });
