import { describe, expect, it } from "vitest";

import { banStandingOf, createUnbannedDependency, dependencyOf } from "./outside-dependency.ts";

describe("dependencyOf", () => {
  it.each([
    { specifier: "lodash", dependency: "lodash" },
    { specifier: "lodash/fp", dependency: "lodash" },
    { specifier: "@date-fns/tz", dependency: "@date-fns/tz" },
    { specifier: "@date-fns/tz/locale", dependency: "@date-fns/tz" },
    { specifier: "JSONStream", dependency: "JSONStream" },
    { specifier: "npm:lodash", dependency: "lodash" },
    { specifier: "npm:lodash@4/fp", dependency: "lodash" },
    { specifier: "npm:@date-fns/tz@1.2.0/locale", dependency: "@date-fns/tz" },
  ])(
    "reads $specifier as the outside dependency $dependency, since a subpath of a dependency is that dependency",
    ({ specifier, dependency }) => {
      const read = dependencyOf({ specifier });

      expect(read).toBe(dependency);
    },
  );
});

describe("banStandingOf", () => {
  it("holds a dependency the catalogue names as banned", () => {
    const standing = banStandingOf({
      namedBans: [{ outsideDependency: "lodash" }],
      dependency: "lodash",
    });

    expect(standing).toBe("banned");
  });

  it.each([{ dependency: "Lodash" }, { dependency: "LODASH" }])(
    "holds $dependency banned, since a ban is not beaten by case",
    ({ dependency }) => {
      const standing = banStandingOf({ namedBans: [{ outsideDependency: "lodash" }], dependency });

      expect(standing).toBe("banned");
    },
  );

  it("holds a sibling package not banned, since the ban list is data", () => {
    const standing = banStandingOf({
      namedBans: [{ outsideDependency: "lodash" }],
      dependency: "lodash-es",
    });

    expect(standing).toBe("not-banned");
  });
});

describe("createUnbannedDependency", () => {
  it.each([
    {
      dependency: "Lodash",
      unbanned: { outcome: "failed", error: { kind: "named-ban", dependency: "Lodash" } },
    },
    {
      dependency: "moment",
      unbanned: { outcome: "failed", error: { kind: "named-ban", dependency: "moment" } },
    },
    { dependency: "zod", unbanned: { outcome: "ok", value: "zod" } },
  ])("holds a record for $dependency to the named bans", ({ dependency, unbanned }) => {
    const namedBans = [{ outsideDependency: "lodash" }, { outsideDependency: "moment" }];

    const standing = createUnbannedDependency({ namedBans, dependency });

    expect(standing).toEqual(unbanned);
  });
});
