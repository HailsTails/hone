import piece0 from "../../../../protocol/plugin-rules/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/CD-14#class-syntax",
    files: [
      "route/\\[id\\].ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
