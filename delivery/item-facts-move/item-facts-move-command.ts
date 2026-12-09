import { fileRoleOf } from "../../src/infrastructure/content-files/item-folders/item-identity.ts";
import { filesUnder } from "../../src/infrastructure/content-files/item-folders/item-listing.ts";
import {
  createDefaultDirectoryPort,
  createDefaultFileTextPort,
} from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultProcessPort } from "../../src/infrastructure/node/process/process-port.ts";
import { mapPageToMovedItem } from "./item-facts-move.ts";

const RULES_FOLDER = "rules";

const PAGE_EXTENSION = ".md";

const FACTS_EXTENSION = ".json";

const process = createDefaultProcessPort({});
const fileText = createDefaultFileTextPort({});
const path = createDefaultPathPort({});
const root = path.resolve({ path: RULES_FOLDER });
const listed =
  root.outcome === "failed"
    ? root
    : filesUnder({ directory: createDefaultDirectoryPort({}), path, root: root.value });

if (listed.outcome === "failed") {
  process.writeError({ text: `cannot list ${RULES_FOLDER}\n` });
  process.exitWith({ code: 1 });
} else {
  const moves = listed.value
    .filter((page) => fileRoleOf({ path: page }) === "page")
    .map((page) => {
      const file = path.join({ segments: [RULES_FOLDER, page] });
      const text = fileText.read({ path: file });
      return {
        file,
        moved: text.outcome === "failed" ? text : mapPageToMovedItem({ text: text.value }),
      };
    });
  const refusals = moves.flatMap(({ file, moved }) =>
    moved.outcome === "failed" ? [`${file} cannot be moved\n`] : [],
  );
  if (refusals.length > 0) {
    process.writeError({ text: refusals.join("") });
    process.exitWith({ code: 1 });
  } else {
    moves.forEach(({ file, moved }) => {
      if (moved.outcome === "ok") {
        fileText.write({ path: file, text: moved.value.page });
        fileText.write({
          path: `${file.slice(0, -PAGE_EXTENSION.length)}${FACTS_EXTENSION}`,
          text: moved.value.facts,
        });
      }
    });
    process.writeOut({ text: `moved the facts of ${moves.length} items\n` });
    process.exitWith({ code: 0 });
  }
}
