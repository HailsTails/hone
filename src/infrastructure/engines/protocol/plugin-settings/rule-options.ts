import { z } from "zod";

import { mapEditionToReach } from "../../../../domain/rule-set/edition-reach.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { JsonValue } from "../../../../domain/settings/json-values/json-value.ts";
import { editionSchema } from "../../../content-files/edition.ts";

type OptionArguments = readonly JsonValue[];

export const ruleOptionsSchema = z.array(z.json()).readonly();

export const createByEditionSchema = <Setting>(request: {
  readonly setting: z.ZodType<Setting, Setting>;
}) =>
  z
    .record(z.string(), request.setting)
    .transform((settings) => new Map(Object.entries(settings)))
    .pipe(z.map(editionSchema, request.setting))
    .readonly();

export const optionsByEditionSchema = createByEditionSchema({ setting: ruleOptionsSchema });

export const mapEditionToReachedEdition = <Setting>(request: {
  readonly byEdition: ReadonlyMap<Edition, Setting> | undefined;
  readonly edition: Edition;
}): Edition | undefined => {
  const { edition } = request;
  return [...(request.byEdition?.keys() ?? [])]
    .filter((introducedIn) => mapEditionToReach({ edition, introducedIn }) === "reached")
    .reduce<Edition | undefined>((latest, candidate) => {
      if (latest === undefined) return candidate;
      return mapEditionToReach({ edition: candidate, introducedIn: latest }) === "reached"
        ? candidate
        : latest;
    }, undefined);
};

export const mapEditionToSetting = <Setting>(request: {
  readonly byEdition: ReadonlyMap<Edition, Setting> | undefined;
  readonly edition: Edition;
}): Setting | undefined => {
  const reached = mapEditionToReachedEdition(request);
  return reached === undefined ? undefined : request.byEdition?.get(reached);
};

export const ruleOptionsOf = (request: {
  readonly settings: {
    readonly options?: OptionArguments;
    readonly optionsByEdition?: ReadonlyMap<Edition, OptionArguments>;
  };
  readonly edition: Edition;
}): OptionArguments =>
  mapEditionToSetting({ byEdition: request.settings.optionsByEdition, edition: request.edition }) ??
  request.settings.options ??
  [];
