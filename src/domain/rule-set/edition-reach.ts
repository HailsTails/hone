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

export const mapEditionsToOrder = (request: {
  readonly editions: readonly Edition[];
}): "ascending" | "unordered" =>
  request.editions.every((edition, index) =>
    request.editions
      .slice(0, index)
      .every(
        (earlier) => mapEditionToOrdinal({ edition: earlier }) < mapEditionToOrdinal({ edition }),
      ),
  )
    ? "ascending"
    : "unordered";
