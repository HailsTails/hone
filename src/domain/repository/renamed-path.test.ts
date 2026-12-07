import { assert, describe, expect, it } from "vitest";

import { basePathOf, headPathByBasePathOf } from "./renamed-path.ts";
import { createRepoPath } from "./repo-path.ts";

const BASKET = "src/basket.ts";
const CART = "src/cart.ts";
const TOTAL = "src/total.ts";

describe("basePathOf", () => {
  it("gives the path git saw a renamed file at in the base", () => {
    const cart = createRepoPath(CART);
    assert(cart.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const seenPath = basePathOf({
      file: cart.value,
      basePathOfRenamed: new Map([[cart.value, { basePath: basket.value, content: "edited" }]]),
    });

    expect(seenPath).toBe(basket.value);
  });

  it("gives a file git saw no rename of at its own path", () => {
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");
    const cart = createRepoPath(CART);
    assert(cart.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const seenPath = basePathOf({
      file: total.value,
      basePathOfRenamed: new Map([[cart.value, { basePath: basket.value, content: "unchanged" }]]),
    });

    expect(seenPath).toBe(total.value);
  });
});

describe("headPathByBasePathOf", () => {
  it("gives the path each renamed file has now, by the path git saw it at in the base", () => {
    const cart = createRepoPath(CART);
    assert(cart.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");
    const sumFile = createRepoPath("src/sum.ts");
    assert(sumFile.outcome === "ok");

    const headPathByBasePath = headPathByBasePathOf({
      renamed: new Map([
        [cart.value, { basePath: basket.value, content: "edited" }],
        [total.value, { basePath: sumFile.value, content: "unchanged" }],
      ]),
    });

    expect(headPathByBasePath).toEqual(
      new Map([
        [basket.value, cart.value],
        ["src/sum.ts", total.value],
      ]),
    );
  });

  it("maps each base path once, so a chain a to b and b to c moves a to b and b to c", () => {
    const cart = createRepoPath(CART);
    assert(cart.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const total = createRepoPath(TOTAL);
    assert(total.outcome === "ok");

    const headPathByBasePath = headPathByBasePathOf({
      renamed: new Map([
        [cart.value, { basePath: basket.value, content: "unchanged" }],
        [total.value, { basePath: cart.value, content: "unchanged" }],
      ]),
    });

    expect(headPathByBasePath).toEqual(
      new Map([
        [basket.value, cart.value],
        [cart.value, total.value],
      ]),
    );
  });

  it("maps a swap both ways, a to b and b to a", () => {
    const cart = createRepoPath(CART);
    assert(cart.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const headPathByBasePath = headPathByBasePathOf({
      renamed: new Map([
        [cart.value, { basePath: basket.value, content: "unchanged" }],
        [basket.value, { basePath: cart.value, content: "unchanged" }],
      ]),
    });

    expect(headPathByBasePath).toEqual(
      new Map([
        [basket.value, cart.value],
        [cart.value, basket.value],
      ]),
    );
  });
});
