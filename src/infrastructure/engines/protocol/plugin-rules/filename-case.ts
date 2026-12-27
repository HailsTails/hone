import { z } from "zod";

import {
  DEFAULT_FILE_CASINGS,
  FILE_CASINGS,
  type FileCasing,
} from "../../../../domain/settings/casing.ts";
import { siteRule } from "./rule-sites.ts";

type FilenameDisposition = "conventional" | "unconventional";

const mapCasingToShape = (casing: FileCasing): RegExp => {
  switch (casing) {
    case "kebab-case":
      return /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
    case "PascalCase":
      return /^[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*)$/u;
    case "camelCase":
      return /^[a-z0-9][A-Za-z0-9]*$/u;
    case "snake_case":
      return /^[a-z0-9]+(?:_[a-z0-9]+)*$/u;
  }
};

type Casings = readonly FileCasing[];

const optionsSchema = z
  .tuple([z.strictObject({ casings: z.array(z.enum(FILE_CASINGS)).min(1) })])
  .or(z.tuple([]));

const ROUTE_SEGMENT = /^(?:\[{1,2}(?:\.\.\.)?[A-Za-z0-9_-]+\]{1,2}|\([A-Za-z0-9_-]+\))/u;

const LEADING_MARKER = /^[.+$]/u;

const EDGE_UNDERSCORES = /^_+|_+$/gu;

const PATH_SEPARATOR = /[\\/]/u;

const mapSegmentToDisposition = (request: {
  readonly segment: string;
  readonly casings: Casings;
}): FilenameDisposition =>
  request.casings.some((casing) => mapCasingToShape(casing).test(request.segment))
    ? "conventional"
    : "unconventional";

const mapExtensionsToDisposition = (request: {
  readonly extensions: readonly string[];
  readonly casings: Casings;
}): FilenameDisposition => {
  const casings = [...DEFAULT_FILE_CASINGS, ...request.casings];
  return request.extensions.every(
    (segment) => mapSegmentToDisposition({ segment, casings }) === "conventional",
  )
    ? "conventional"
    : "unconventional";
};

const mapRouteToDisposition = (request: {
  readonly name: string;
  readonly route: string;
  readonly casings: Casings;
}): FilenameDisposition => {
  const rest = request.name.slice(request.route.length);
  if (rest === "") {
    return "conventional";
  }
  return rest.startsWith(".")
    ? mapExtensionsToDisposition({ extensions: rest.slice(1).split("."), casings: request.casings })
    : "unconventional";
};

const mapPlainNameToDisposition = (request: {
  readonly name: string;
  readonly casings: Casings;
}): FilenameDisposition => {
  const { name, casings } = request;
  const [stem = "", ...extensions] = name.split(".");
  const segment = stem.replace(EDGE_UNDERSCORES, "");
  return mapSegmentToDisposition({ segment, casings }) === "conventional"
    ? mapExtensionsToDisposition({ extensions, casings })
    : "unconventional";
};

const mapBasenameToDisposition = (request: {
  readonly basename: string;
  readonly casings: Casings;
}): FilenameDisposition => {
  const { casings } = request;
  const name = request.basename.replace(LEADING_MARKER, "");
  const route = ROUTE_SEGMENT.exec(name);
  return route === null
    ? mapPlainNameToDisposition({ name, casings })
    : mapRouteToDisposition({ name, route: route[0], casings });
};

const filenameCase = siteRule({
  meta: {
    type: "suggestion",
    docs: { description: "Require file names in a chosen casing" },
    schema: [
      {
        type: "object",
        properties: { casings: { type: "array", items: { enum: FILE_CASINGS }, minItems: 1 } },
        required: ["casings"],
        additionalProperties: false,
      },
    ],
    messages: {
      filenameCase: "Name this file in {{casings}}.",
    },
  },
  observe: (context) => ({
    file: () => {
      const basename = context.filename.split(PATH_SEPARATOR).at(-1) ?? "";
      const [chosen = { casings: DEFAULT_FILE_CASINGS }] = optionsSchema.parse(context.options);
      const { casings } = chosen;
      if (mapBasenameToDisposition({ basename, casings }) === "conventional") {
        return;
      }
      context.report({
        loc: { line: 1, column: 0 },
        messageId: "filenameCase",
        data: { casings: casings.join(" or ") },
      });
    },
  }),
});

export default {
  meta: { name: "hone-filename-case", version: "0.0.0-local" },
  rules: { "filename-case": filenameCase },
};
