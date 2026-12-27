import type { Edition, EditionReach, WrittenEdition } from "./edition-types.ts";

export const EDITION_PATTERN = /^[1-9][0-9]*$/;

export const isEdition = (text: string): text is Edition => EDITION_PATTERN.test(text);

const mapEditionToOrdinal = (request: { readonly edition: Edition | WrittenEdition }): number =>
  Number(request.edition);

export const mapEditionToReach = (request: {
  readonly edition: Edition;
  readonly introducedIn: Edition | WrittenEdition;
}): EditionReach =>
  mapEditionToOrdinal({ edition: request.edition }) >=
  mapEditionToOrdinal({ edition: request.introducedIn })
    ? "reached"
    : "not-reached";

export type EditionOrderBreak = { readonly index: number; readonly previous: Edition };

export const mapEditionsToOrderBreaks = (request: {
  readonly editions: readonly Edition[];
}): readonly EditionOrderBreak[] =>
  request.editions.flatMap((edition, index) => {
    const previous = request.editions[index - 1];
    if (previous === undefined) {
      return [];
    }
    return mapEditionToOrdinal({ edition: previous }) < mapEditionToOrdinal({ edition })
      ? []
      : [{ index, previous }];
  });
