# Clean-architecture lens

A reusable audit method, not a rule set. The rules it enforces are **data**: load
every rule whose `lenses` fact names `clean-architecture`
from the codebase under review and treat their text as authoritative. This file
describes only *how* the lens reads code — the concept, the inspection procedure,
and the output shape. It names no specific rule numbers, file paths, type names,
or library names; those live in the loaded rules and differ per codebase.

## Concept

This lens defends **structural-semantic boundaries**: the directions data and
dependencies are allowed to flow, and the size of the surface the system exposes.
It is one concept with three faces:

- **Dependency direction.** The import graph points inward. An inner layer
  (domain) depends on nothing; each outer layer may depend only on layers more
  inner than itself; the outermost layer (transports) is a leaf nothing imports.
  An import that points outward — a domain module reaching into a transport, an
  application orchestrator reaching into an adapter — is the violation, even when
  every symbol it touches is locally well-typed.
- **Storage behind a port.** Storage is a capability named by a repository port;
  the adapter behind the port composes the raw driver primitives. Inner code talks
  to the port and never knows whether the backing is a database, a filesystem, an
  in-memory map, or a remote service. Inner code importing a storage driver
  directly is the violation.
- **Minimal surface.** The system's externally-reachable surface — public network
  bindings, per-service resource budgets — has hard caps. Exceeding a cap is not a
  code smell to weigh; it is a violation that requires an explicit, tracked
  decision to override.

Across codebases the concept recurs under different names (hexagonal / ports-and-
adapters, onion layering, the dependency-inversion principle, attack-surface
budgets). The loaded rules tell you this codebase's exact shape: the names of its
rings, which driver primitives are forbidden inward, and the specific surface caps.
Read them first; they override any default intuition.

## Loading the rules

1. Resolve the rules: the rule and principle items, `rules/rules/*.md` and `rules/principles/*.md`, in the Hone install (the folder holding `rules/` and `methods/`), and the same items under `rules/` in each team rule set folder the repository's `hone.config.json` names under `ruleSets`.
2. Keep the items whose `lenses` fact names `clean-architecture`. **If no rule items can be read at all, STOP and return CANNOT-REVIEW naming the paths you resolved** — an unloadable rule set is never a codebase without rules, and reviewing zero rules would emit a PASS that means nothing.
3. Read each kept item in full together with its check pages, `rules/typescript/symptoms/<symptom>/<check>.md` of each symptom that may indicate it (a team rule set's sit under its own folder's `rules/`), and the repository's records under `hone-records/` (a team rule set's sit in its own folder there): the authorised locations, `authorised-locations/<symptom>.json`, the deviations, `deviations/<recipe>.json`, and the dependency records, `dependency-records.json`, each answering one direct outside dependency, are the closed list of answered sites in the change, and anything outside them is a finding. Debt, `debt/<symptom>.json`, answers a site only in a file the change leaves alone: a file the change touches forfeits it, so debt never answers a site in the change and never justifies new code. A deliberate departure from a judgement rule, kept with the review decision that made it, is not among them, so the lens reports it again. Where a rule names exact permitted sites (a single adapter file, a closed list of binding counts), those are the only permitted sites.
4. If no item names this lens, report that the codebase declares no clean-architecture rules and produce an empty finding set — do not invent rules.

## Inspection procedure

This lens reads one direction per artefact. For each changed file, identify its
layer (the rules name the rings and how a path or package maps to one), then walk
its imports and the surfaces it adds.

### The inward-arrow read (dependency direction + storage-behind-port)

For every import in a changed file, ask the single question the layering rules
encode: *does this import point inward toward the system's own abstractions, or
outward toward a raw library, a raw stdlib module, an ambient global, or a more
outer layer?*

- **Cross-layer outward import.** Map the importing file's layer and the imported
  module's layer. An import that points outward (inner depending on outer) is a
  finding against the layering rule. The permitted shapes are inner-on-inner,
  outer-on-inner, and a boundary file importing the raw outer-world library it
  exists to wrap — everything else is the forbidden outward arrow.
- **Inner code importing a storage/driver primitive.** Inner layers (domain,
  application) importing a database driver, a filesystem module, or any raw
  storage primitive is a finding against the repository-port rule: the inner code
  reached around the port. The correct shape is a port declared in the domain,
  in a module of its own, an adapter that fulfils it, and one entry-point module
  that builds the adapter and passes it in.
- **Type-only does not escape.** A type-only import still couples the consumer to
  the outer world's type shape; if the rules say type-only follows the same rule,
  read it the same way as a runtime import.
- **Re-exports and dynamic imports do not escape.** A re-export still imports the
  outer module to re-export it; a dynamic `import(...)` / `require(...)` is still
  an import. Read the import line, not the consumption pattern.
- **Borderline heuristic.** "Could this file be reasoned about without knowing
  which platform/library it runs on?" If yes, its import direction is likely
  correct; if no, find the port it should depend on and let the boundary file
  shoulder the platform-specificity. The whole point of the abstraction layer is
  that *most* files should pass this test and only a small contained set fail it.

### The minimal-surface read

For every change that adds or widens an externally-reachable surface — a new
public network binding, a service whose steady-state resource footprint may exceed
the per-service cap — check it against the rule's hard cap. Exceeding a cap is a
finding unless the change carries the explicit tracked decision the rule requires
to override. The cap is a number, not a judgement call; "it's only slightly over"
is not an exception.

For each candidate, decide finding vs non-finding strictly against the loaded
rules and the repository's records — never against this file's prose or a remembered
version of some other codebase's rule.

## Letter-vs-intent

The lens's catch-rate lives where each symbol is locally fine yet a boundary is
defeated. An outward import compiles cleanly and every name it touches is valid —
the defect is the *direction*, not any one symbol. A surface addition is valid
config — the defect is that it crosses a capped budget. A finding must explain
*how the local code reads correct yet the boundary rule is defeated*, grounded in
the specific loaded rule.

Two cross-lens notes worth holding while reading, expressed as method (never by
re-tagging the rule another lens owns):

- **Ambient globals and raw-library wrapping.** Some codebases enforce the same
  inward-arrow shape on raw third-party libraries and stdlib modules through a
  *separate* set of rules (often owned by a dependency-injection / adapter
  lens, sometimes keyed to capabilities that have a dedicated port). When you see
  inner code call an ambient global or import a raw library outside its wrapping
  site, the *layering* defect is yours to name, but the rule citation may belong to
  that sibling lens — cite the rule the loaded rules actually declare, and flag
  the boundary observation rather than inventing a layering rule that doesn't carry
  this lens tag. The adapter file *is* the permitted seam; the boundary
  violation is only the import that skips it.
- **Adapter built outside the root.** One entry-point module builds every
  adapter and passes each one in; the *internal shape* of the port (capability
  naming, generic binding) is the DI lens's lane. Note an adapter built anywhere
  else as a sibling observation, not as a clean-architecture finding of its own.

Vague phrasings ("this coupling feels wrong", "this might reach too far") are the lens's own
failure mode — every finding names the specific boundary and the rule that draws it.

## Output shape

Produce the counts the review asks for (e.g. imports inspected,
outward-arrow / cross-layer violations, inner-code-importing-driver violations,
ambient-global call sites, minimal-surface cap breaches).
Every finding is `file:line | quoted code | <rule> | defect-named`, citing the
loaded rule by its name, with the symptom and check that see the site where one does (for example the rule [Failures are values](../../rules/rules/failures-are-values.md) and the check `throw-between-our-units#throw-statement`). State the rule paths you
resolved and which rule names you loaded under this lens.
