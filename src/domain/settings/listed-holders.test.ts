import { assert, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { everyOk } from "./every-ok.ts";
import { type HolderFaultKinds, mapListedHoldersToFaults } from "./listed-holders.ts";

it("gives no fault for holders that each reach only earlier ones, with each name and folder once", () => {
  const folders = everyOk({
    entries: ["src/kernel", "src/run", "src/report"] as const,
    resolve: createRepoPath,
  });
  assert(folders.outcome === "ok");
  const [kernel, run, report] = folders.value;
  const kinds: HolderFaultKinds<string> = {
    namedTwice: (name) => `named ${name}`,
    folderListedTwice: (folder) => `folder ${folder}`,
    laterReached: ({ holder, reached }) => `later ${holder} ${reached}`,
    reachedTwice: ({ holder, reached }) => `twice ${holder} ${reached}`,
  };

  const faults = mapListedHoldersToFaults({
    holders: [
      { name: "kernel", folders: [kernel], reaches: [] },
      { name: "run", folders: [run], reaches: ["kernel"] },
      { name: "report", folders: [report], reaches: ["kernel", "run"] },
    ],
    kinds,
  });

  expect(faults).toEqual([]);
});

it.each([
  {
    name: "a name used by three holders, once",
    holders: [
      { name: "kernel", folders: [], reaches: [] },
      { name: "kernel", folders: [], reaches: [] },
      { name: "kernel", folders: [], reaches: [] },
    ],
    faults: ["named kernel"],
  },
  {
    name: "a reach of a later holder",
    holders: [
      { name: "kernel", folders: [], reaches: ["run"] },
      { name: "run", folders: [], reaches: [] },
    ],
    faults: ["later kernel run"],
  },
  {
    name: "a reach of an unknown holder",
    holders: [{ name: "kernel", folders: [], reaches: ["billing"] }],
    faults: ["later kernel billing"],
  },
  {
    name: "a holder reaching itself",
    holders: [{ name: "kernel", folders: [], reaches: ["kernel"] }],
    faults: ["later kernel kernel"],
  },
  {
    name: "a reach given twice",
    holders: [
      { name: "kernel", folders: [], reaches: [] },
      { name: "run", folders: [], reaches: ["kernel", "kernel"] },
    ],
    faults: ["twice run kernel"],
  },
] as const)("gives $name as its fault", ({ holders, faults }) => {
  const kinds: HolderFaultKinds<string> = {
    namedTwice: (name) => `named ${name}`,
    folderListedTwice: (folder) => `folder ${folder}`,
    laterReached: ({ holder, reached }) => `later ${holder} ${reached}`,
    reachedTwice: ({ holder, reached }) => `twice ${holder} ${reached}`,
  };

  const given = mapListedHoldersToFaults({ holders, kinds });

  expect(given).toEqual(faults);
});

it("gives a folder listed by two holders", () => {
  const folder = createRepoPath("src/kernel");
  assert(folder.outcome === "ok");
  const kinds: HolderFaultKinds<string> = {
    namedTwice: (name) => `named ${name}`,
    folderListedTwice: (listed) => `folder ${listed}`,
    laterReached: ({ holder, reached }) => `later ${holder} ${reached}`,
    reachedTwice: ({ holder, reached }) => `twice ${holder} ${reached}`,
  };

  const faults = mapListedHoldersToFaults({
    holders: [
      { name: "kernel", folders: [folder.value], reaches: [] },
      { name: "run", folders: [folder.value], reaches: [] },
    ],
    kinds,
  });

  expect(faults).toEqual(["folder src/kernel"]);
});
