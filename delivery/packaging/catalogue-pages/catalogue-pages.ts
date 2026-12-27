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
import { listReviewOnlyChecks } from "../../../src/infrastructure/upgrade/version-one-clauses/clause-judgements.ts";
import {
  VERSION_ONE_NAMES_SEGMENTS,
  type VersionOneNames,
  mapDocumentToVersionOneNames,
} from "../../../src/infrastructure/upgrade/version-one-names/version-one-names.ts";
import { casesPageOf } from "./cases-page.ts";
import type { CataloguePageFailure } from "./catalogue-page-failure.ts";
import type { CataloguePage, ItemPathPort, Rendered } from "./catalogue-page.ts";
import { addressedCheckOf, checksPageOf } from "./checks-page.ts";
import { principlesPageOf } from "./principles-page.ts";
import { recipesPageOf } from "./recipes-page.ts";
import { rulesPageOf } from "./rules-page.ts";
import { createSymptomsPage } from "./symptoms-page.ts";
import type { VersionOneSightsPort } from "./version-one-sights-port.ts";

type SourceFile = { readonly path: string; readonly text: string };

type CataloguePageItem = ProsedItem & { readonly path: string };

const RULES_FOLDER = "rules/";

const NAMES_PATH = VERSION_ONE_NAMES_SEGMENTS.join("/");

const mapRefusalToFailure = (request: ItemFileRefusal): CataloguePageFailure => ({
  kind: "item-file-refused",
  path: `${RULES_FOLDER}${request.path}`,
  detail: request.detail,
});

const mapPlacedItemRefusalToFailure = (request: PlacedItemRefusal): CataloguePageFailure =>
  request.kind === "facts-in-page"
    ? { kind: "facts-in-page", path: `${RULES_FOLDER}${request.path}` }
    : mapRefusalToFailure(request);

const readSourceText = (request: {
  readonly texts: ReadonlyMap<string, string>;
  readonly path: string;
}): Rendered<string> => {
  const text = request.texts.get(request.path);
  return text === undefined
    ? {
        outcome: "failed",
        error: { kind: "source-missing", path: `${RULES_FOLDER}${request.path}` },
      }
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
    ? { outcome: "failed", error: mapPlacedItemRefusalToFailure(prosedItem.error) }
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
    return { outcome: "failed", error: mapRefusalToFailure(paired.error) };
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
    return { outcome: "failed", error: { kind: "source-missing", path: NAMES_PATH } };
  }
  const document = mapTextToJson({ text: file.text });
  if (document.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "catalogue-unloaded",
        failure: { kind: "file-malformed", path: NAMES_PATH, detail: document.error },
      },
    };
  }
  const names = mapDocumentToVersionOneNames({ document: document.value, path: NAMES_PATH });
  return names.outcome === "failed"
    ? { outcome: "failed", error: { kind: "catalogue-unloaded", failure: names.error } }
    : names;
};

const readCheckBindings = (request: {
  readonly file: CatalogueFile;
  readonly engineBindings: EngineBindingsRepository;
}): Rendered<EngineBindings> => {
  const bindings = request.engineBindings.read({
    checks: request.file.checks.map(addressedCheckOf),
  });
  return bindings.outcome === "failed"
    ? { outcome: "failed", error: { kind: "catalogue-unloaded", failure: bindings.error } }
    : bindings;
};

export const createCataloguePages = (request: {
  readonly files: readonly SourceFile[];
  readonly engineBindings: EngineBindingsRepository;
  readonly versionOneSights: VersionOneSightsPort;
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
  const sights = request.versionOneSights.read({ names: names.value });
  if (sights.outcome === "failed") {
    return { outcome: "failed", error: { kind: "catalogue-unloaded", failure: sights.error } };
  }
  const placed = items.value.map((each) => each.placed);
  const checkForms = readFormsOfCheckItems({
    items: placed,
    readCheckForms: request.versionOneSights.readCheckForms,
  });
  if (checkForms.outcome === "failed") {
    return { outcome: "failed", error: { kind: "catalogue-unloaded", failure: checkForms.error } };
  }
  const file = createCatalogueFile({
    items: placed,
    beside: {
      checkForms: checkForms.value,
      namedChecks: [...names.value.clauseOfCheck.keys()],
      formatsOfToday: names.value.formatsOfToday,
    },
  });
  if (file.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapRefusalToFailure({ path: "", detail: { kind: "item", fault: file.error } }),
    };
  }
  const bindings = readCheckBindings({ file: file.value, engineBindings: request.engineBindings });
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
  const symptoms = createSymptomsPage({
    ...source,
    reviewOnlyChecks: listReviewOnlyChecks({ clauses: sights.value, names: names.value }),
  });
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
