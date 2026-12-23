import type { EngineBindingsRepository } from "../../../src/application/ports/engine-bindings-repository.ts";
import { compareCodeUnits } from "../../../src/domain/code-unit-order.ts";
import type { EngineBindings } from "../../../src/domain/rule-set/engine-bindings.ts";
import {
  createCatalogueFile,
  readFormsOfCheckItems,
} from "../../../src/infrastructure/content-files/item-folders/item-document.ts";
import {
  type ItemFileRefusal,
  type ItemFiles,
  mapPathsToItemFiles,
} from "../../../src/infrastructure/content-files/item-folders/item-identity.ts";
import {
  createPlacedItem,
  type FactsText,
  type PlacedItemRefusal,
  type ProsedItem,
} from "../../../src/infrastructure/content-files/item-folders/placed-item.ts";
import { mapTextToJson } from "../../../src/infrastructure/content-files/parsed-json.ts";
import type { CatalogueFile } from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import {
  VERSION_ONE_NAMES_SEGMENTS,
  type VersionOneNames,
  mapDocumentToVersionOneNames,
} from "../../../src/infrastructure/disciplines-file/version-one-names.ts";
import { mapLoadFailureToText } from "../../../src/infrastructure/printed-report/load-failures/load-failure-text.ts";
import { casesPageOf } from "./cases-page.ts";
import type { CatalogueClausesPort } from "./catalogue-clauses-port.ts";
import type { CataloguePage, ItemPathPort, Rendered } from "./catalogue-page.ts";
import { addressedCheckOf, checksPageOf } from "./checks-page.ts";
import { principlesPageOf } from "./principles-page.ts";
import { recipesPageOf } from "./recipes-page.ts";
import { rulesPageOf } from "./rules-page.ts";
import { symptomsPageOf } from "./symptoms-page.ts";

type SourceFile = { readonly path: string; readonly text: string };

type CataloguePageItem = ProsedItem & { readonly path: string };

const RULES_FOLDER = "rules/";

const NAMES_PATH = VERSION_ONE_NAMES_SEGMENTS.join("/");

const mapRefusalToError = (request: ItemFileRefusal): string =>
  mapLoadFailureToText({
    failure: {
      kind: "file-malformed",
      path: `${RULES_FOLDER}${request.path}`,
      detail: request.detail,
    },
  });

const mapPlacedItemRefusalToError = (request: PlacedItemRefusal): string =>
  request.kind === "facts-in-page"
    ? `${RULES_FOLDER}${request.path} holds its facts in a fenced json block; move them into the .json file beside it`
    : mapRefusalToError(request);

const readSourceText = (request: {
  readonly texts: ReadonlyMap<string, string>;
  readonly path: string;
}): Rendered<string> => {
  const text = request.texts.get(request.path);
  return text === undefined
    ? { outcome: "failed", error: `${RULES_FOLDER}${request.path} is not among the files` }
    : { outcome: "ok", value: text };
};

const readFactsText = (request: {
  readonly texts: ReadonlyMap<string, string>;
  readonly files: ItemFiles;
}): Rendered<FactsText> => {
  if (request.files.factsFile === "absent") {
    return { outcome: "ok", value: { file: "absent" } };
  }
  const text = readSourceText({ texts: request.texts, path: request.files.facts });
  return text.outcome === "failed"
    ? text
    : { outcome: "ok", value: { file: "present", text: text.value } };
};

const readCataloguePageItem = (request: {
  readonly texts: ReadonlyMap<string, string>;
  readonly files: ItemFiles;
}): Rendered<CataloguePageItem> => {
  const { files } = request;
  const page = readSourceText({ texts: request.texts, path: files.page });
  if (page.outcome === "failed") {
    return page;
  }
  const facts = readFactsText(request);
  if (facts.outcome === "failed") {
    return facts;
  }
  const prosedItem = createPlacedItem({ files, page: page.value, facts: facts.value });
  return prosedItem.outcome === "failed"
    ? { outcome: "failed", error: mapPlacedItemRefusalToError(prosedItem.error) }
    : { outcome: "ok", value: { ...prosedItem.value, path: files.page } };
};

const readCataloguePageItems = (request: {
  readonly files: readonly SourceFile[];
}): Rendered<readonly CataloguePageItem[]> => {
  const texts = new Map(
    request.files
      .filter((file) => file.path.startsWith(RULES_FOLDER))
      .map((file): readonly [string, string] => [file.path.slice(RULES_FOLDER.length), file.text]),
  );
  const paired = mapPathsToItemFiles({
    paths: [...texts.keys()].toSorted((left, right) => compareCodeUnits({ left, right })),
  });
  if (paired.outcome === "failed") {
    return { outcome: "failed", error: mapRefusalToError(paired.error) };
  }
  const read = paired.value.map((files) => readCataloguePageItem({ texts, files }));
  const failure = read.find((each) => each.outcome === "failed");
  return failure?.outcome === "failed"
    ? failure
    : { outcome: "ok", value: read.flatMap((each) => (each.outcome === "ok" ? [each.value] : [])) };
};

const readVersionOneNames = (request: {
  readonly files: readonly SourceFile[];
}): Rendered<VersionOneNames> => {
  const file = request.files.find((each) => each.path === NAMES_PATH);
  if (file === undefined) {
    return { outcome: "failed", error: `${NAMES_PATH} is not among the files` };
  }
  const document = mapTextToJson({ text: file.text });
  if (document.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapLoadFailureToText({
        failure: { kind: "file-malformed", path: NAMES_PATH, detail: document.error },
      }),
    };
  }
  const names = mapDocumentToVersionOneNames({ document: document.value, path: NAMES_PATH });
  return names.outcome === "failed"
    ? { outcome: "failed", error: mapLoadFailureToText({ failure: names.error }) }
    : names;
};

const bindingsOf = (request: {
  readonly file: CatalogueFile;
  readonly engineBindings: EngineBindingsRepository;
}): Rendered<EngineBindings> => {
  const bindings = request.engineBindings.read({
    checks: request.file.checks.map(addressedCheckOf),
  });
  return bindings.outcome === "failed"
    ? { outcome: "failed", error: mapLoadFailureToText({ failure: bindings.error }) }
    : bindings;
};

export const createCataloguePages = (request: {
  readonly files: readonly SourceFile[];
  readonly engineBindings: EngineBindingsRepository;
  readonly clauses: CatalogueClausesPort;
  readonly path: ItemPathPort;
}): Rendered<readonly CataloguePage[]> => {
  const names = readVersionOneNames(request);
  if (names.outcome === "failed") {
    return names;
  }
  const items = readCataloguePageItems(request);
  if (items.outcome === "failed") {
    return items;
  }
  const sights = request.clauses.read({ names: names.value });
  if (sights.outcome === "failed") {
    return { outcome: "failed", error: mapLoadFailureToText({ failure: sights.error }) };
  }
  const placed = items.value.map((each) => each.placed);
  const checkForms = readFormsOfCheckItems({
    items: placed,
    readCheckForms: request.clauses.readCheckForms,
  });
  if (checkForms.outcome === "failed") {
    return { outcome: "failed", error: mapLoadFailureToText({ failure: checkForms.error }) };
  }
  const file = createCatalogueFile({
    items: placed,
    beside: {
      clauses: sights.value,
      checkForms: checkForms.value,
      clauseOfCheck: names.value.clauseOfCheck,
      formatsOfToday: names.value.formatsOfToday,
    },
  });
  if (file.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapRefusalToError({ path: "", detail: { kind: "item", fault: file.error } }),
    };
  }
  const bindings = bindingsOf({ file: file.value, engineBindings: request.engineBindings });
  if (bindings.outcome === "failed") {
    return bindings;
  }
  const source = {
    file: file.value,
    prose: new Map(items.value.map((each): readonly [string, string] => [each.path, each.prose])),
    path: request.path,
  };
  const cases = casesPageOf(source);
  if (cases.outcome === "failed") {
    return cases;
  }
  const symptoms = symptomsPageOf(source);
  return symptoms.outcome === "failed"
    ? symptoms
    : {
        outcome: "ok",
        value: [
          principlesPageOf(source),
          rulesPageOf(source),
          cases.value,
          recipesPageOf(source),
          symptoms.value,
          checksPageOf({ ...source, bindings: bindings.value }),
        ],
      };
};
