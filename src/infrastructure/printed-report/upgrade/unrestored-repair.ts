import type { Unrestored } from "../../../application/ports/upgrade/proof-outcome.ts";

export type UnrestoredRepair = "delete-file" | "delete-folder" | "restore-file";

export const mapUnrestoredToRepair = (request: {
  readonly written: Unrestored["written"];
}): UnrestoredRepair => {
  switch (request.written) {
    case "file-created":
      return "delete-file";
    case "directory-created":
      return "delete-folder";
    case "file-replaced":
    case "file-removed":
    case "broken-link-removed":
      return "restore-file";
  }
};
