import { mapPathToFileRole } from "../../content-files/item-folders/item-identity.ts";

export type ItemFile = { readonly path: string; readonly text: string };

export type ExampleSection = "on-the-page" | "absent";

export type ExampleStanding = "to-write" | "written" | "clashing";

export const mapExampleToStanding = (request: {
  readonly files: readonly ItemFile[];
  readonly section: ExampleSection;
  readonly held: readonly ItemFile[];
}): ExampleStanding => {
  const found = request.files.map(({ path, text }) => ({
    path,
    text,
    heldText: request.held.find((file) => file.path === path)?.text,
  }));
  const differing = found.filter(
    ({ heldText, text }) => heldText !== undefined && heldText !== text,
  );
  const complete = found.every(({ heldText }) => heldText !== undefined);
  if (differing.length === 0) {
    return complete ? "written" : "to-write";
  }
  const movedBefore =
    request.section === "absent" &&
    differing.every(({ path }) => mapPathToFileRole({ path }) === "page");
  return complete && movedBefore ? "written" : "clashing";
};
