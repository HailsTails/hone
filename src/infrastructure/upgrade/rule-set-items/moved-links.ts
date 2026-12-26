import { LINE_BREAK } from "../../../domain/line-break.ts";
import { mapLinesToScan, mapTitleToAnchor } from "../../content-files/item-folders/item-text.ts";

type MapTarget = (target: string) => string;

type LinksRequest = {
  readonly page: string;
  readonly recipe: string;
  readonly examples: readonly string[];
};

const CODE_SPAN_OR_LINK_TARGET = /`[^`]*`|(?<=\]\(|^ {0,3}\[[^\]]+\]: +)[^)\s]+/g;

const CODE_SPAN_OPENING = "`";

const HEADING = /^#+ (?<title>.*)$/;

const ANCHOR_OPENING = "#";

const NOT_RELATIVE = /^(?:[a-z][a-z0-9+.-]*:|\/)/i;

const mapLineToLinked = (request: {
  readonly line: string;
  readonly mapTarget: MapTarget;
}): string =>
  request.line.replace(CODE_SPAN_OR_LINK_TARGET, (found) =>
    found.startsWith(CODE_SPAN_OPENING) ? found : request.mapTarget(found),
  );

const mapPageToLinked = (request: {
  readonly page: string;
  readonly mapTarget: (request: {
    readonly target: string;
    readonly headings: readonly string[];
  }) => string;
}): string => {
  const lines = request.page.split(LINE_BREAK);
  const { blocks } = mapLinesToScan({ lines });
  const prose = new Set(
    lines.flatMap((_line, at) =>
      blocks.some(({ closing, opening }) => at >= opening && at <= closing) ? [] : [at],
    ),
  );
  const headings = lines
    .filter((_line, at) => prose.has(at))
    .flatMap((line) => HEADING.exec(line)?.groups?.["title"] ?? [])
    .map((title) => mapTitleToAnchor({ title }));
  return lines
    .map((line, at) =>
      prose.has(at)
        ? mapLineToLinked({
            line,
            mapTarget: (target) => request.mapTarget({ target, headings }),
          })
        : line,
    )
    .join("\n");
};

export const mapRecipePageToLinked = (request: LinksRequest): string =>
  mapPageToLinked({
    page: request.page,
    mapTarget: ({ headings, target }) => {
      const anchor = target.slice(ANCHOR_OPENING.length);
      return target.startsWith(ANCHOR_OPENING) &&
        request.examples.includes(anchor) &&
        !headings.includes(anchor)
        ? `${request.recipe}/${anchor}.md`
        : target;
    },
  });

export const mapExamplePageToLinked = (request: LinksRequest): string =>
  mapPageToLinked({
    page: request.page,
    mapTarget: ({ headings, target }) => {
      if (!target.startsWith(ANCHOR_OPENING)) {
        return NOT_RELATIVE.test(target) ? target : `../${target}`;
      }
      const anchor = target.slice(ANCHOR_OPENING.length);
      if (headings.includes(anchor)) {
        return target;
      }
      return request.examples.includes(anchor)
        ? `${anchor}.md`
        : `../${request.recipe}.md${target}`;
    },
  });
