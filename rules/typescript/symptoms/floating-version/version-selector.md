# version-selector

Floating versions the repository runs, including development dependencies, private package dependencies, package managers and workflow tools. Published dependency and peer ranges can express compatibility.

Edition 2 judges pnpm catalogs where they declare a version: it flags floating catalog declarations, at the version in `pnpm-workspace.yaml`, and leaves a `catalog:` reference in a package manifest to its catalog. Edition 1 reports a `catalog:` reference as floating.
