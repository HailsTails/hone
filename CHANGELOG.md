# Changelog

Every release of Hone, newest first. `pnpm run release-pull-request` writes each new section from the commits merged to `main` since the previous release tag, whose subjects are the squash-merged pull request titles; README.md's Compatibility section says what each kind of release may change. The sections below were written by hand from the merged pull requests when the changelog started.

## 3.2.0

### Breaking changes

- a debt count below the findings it answers now fails the run; after upgrading, run hone project, then hone record-debt and hone prune-debt, and commit what they write; on `"checkEditions": "latest"` this also records the findings of this release's new editions (#1637)
- a tracked file whose name isn't valid UTF-8 now stops the run instead of passing unjudged; exclude the folder that holds it, or rename the file (#1683)

### Features

- a nested ternary is flagged under tangled-function (#1636)
- a test that asserts nothing is flagged under test-switched-off (#1639)
- read changed paths and added lines from Git history (#1628)
- test-body edition 5 flags expect.any as part of a value asserted (#1642)
- a run lists the files it left out because git does not track them (#1643)
- import-or-require edition 3 judges every script file, not only .ts and .tsx (#1647)
- a regular expression written in more than one file is flagged under duplicate-decision (#1667)
- a walker hit reports only its form, and each form's fix is declared in its check's JSON (#1668)
- compiler-overrides findings carry their reference facts as data (#1675)
- walker: layer-directions edition 2 judges imports through package names and aliases (#1680)
- naming-convention edition 3 also checks the names typescript-eslint skips; it changes the ESLint projection, so after selecting it, or upgrading on `"checkEditions": "latest"`, run hone project and commit the result (#1684)
- Oxlint checks can read types (#1688)
- a run can leave checks that read types to another run (#1672)
- a team's own Oxlint runs the checks that read types (#1689)
- find promises left unhandled, misplaced or awaited for nothing (#1690)
- default-on-a-closed-union#default-arm edition 2 finds a default arm after a case in braces (#1691)
- find a switch that leaves out a member of a closed union (#1692)
- find a condition whose type leaves it one way to go (#1693)
- find a returned outcome nobody reads (#1673)
- loop-keyword#loop-statement edition 2 also finds for...in loops (#1738)
- wide-input#unread-parameter edition 2 finds a leading unread parameter in a signature the unit owns; it changes the ESLint projection, so after selecting it, or upgrading on `"checkEditions": "latest"`, run hone project and commit the result (#1739)
- failure-shaped-as-success#unread-outcome edition 2 finds unread arrays and tuples of outcomes, such as an awaited Promise.all of outcome-returning calls (#1742)
- walker: fixture-imports edition 2 judges imports through package names and aliases (#1755)
- outside-dependency-vocabulary-for-basic-logic#vocabulary-imports finds imports of neverthrow, ts-pattern, fp-ts, type-fest and lodash (#1792)
- the Oxlint projection holds a type-reading rule that needs strict compiler options only for the files whose tsconfig turns them on; after changing those options, run hone project and commit the result (#1759)
- floating-version#version-selector judges pnpm catalog declarations from edition 2 (#1797)

### Fixes

- note confined entries that cannot name a package (#1634)
- the temporary-directory port removes its folder once and gives every failure one kinded type (#1640)
- import-or-require reads confined packages from the parsed import at every edition, so text in a string, template or comment is no longer flagged; run hone prune-debt to clear the records this leaves stale (#1646)
- an untracked name Hone can't hold as a path no longer fails a run with a base (#1652)
- authorise --repoint's help names every binding it keeps, and Specific has one import path (#1654)
- a team's ESLint piece is refused in a plugin namespace Hone registers, decided by one namespace owner (#1655)
- name what upgrade and prune-debt change in the settings file (#1656)
- sort in code-unit order wherever Hone chooses an order (#1678)
- refuse a piece that reuses a typed rule on ESLint, naming the piece and rule (#1682)
- show every command's load failure paths relative to the repository (#1740)
- wide-input#unread-parameter edition 2 leaves a function handed over in an object or a list to its caller (#1745)
- wide-input#unread-parameter edition 2 leaves a function whose value goes anywhere but a call of it to its caller (#1751)
- a missing selected rule is left out alike in a run and the projection (#1764)
- a record on a check the settings don't run is unjudged, not stale, so prune-debt and upgrade keep it (#1766)
- hone authorise --repoint changes only the evidence, and names only what it compared (#1777)
- the catalogue reads a team's pieces from its engines folder (#1794)
- a team check's form with no fix sentence loads, with a settings note (#1795)
- when hone project detects the ESLint config lookup, it stops on a package.json it cannot read or parse and names the file, as hone check already does (#1783)
- packages that select from the same team plugin files share one combined plugin; a committed projection with such a namespace changes, so run hone project and commit the result in every package that shares it (#1805)
- ESLint keeps reporting a selected rule as unknown when its own source lacks it, whichever package's config loads first (#1821)

### Other changes

- one domain owner for code-unit string order (#1469)
- the speed gate also times an Oxlint sample (#1287)
- the speed tool counts Oxlint launches only for a sample that runs a check on oxlint (#1499)
- the speed jobs get a measured time limit (#1500)
- describe naming convention coverage (#1607)
- build rule-set name refusals in Settings (#1561)
- count unjudged records separately across rule sets (#1626)
- one tool-neutral rule decides own code from outside code (#1648)
- the piece import guard reads the walker's parsed imports (#1649)
- Hone's delivery guards read the walker's written imports, and type-only is decided once (#1650)
- give the line-break pattern one owner (#1674)
- source line splits, escaped patterns and name shapes each have one owner (#1676)
- Hone's domain settings and gathered outcomes files carry no debt records (#1677)
- prove code-unit order in the readers #1616 names (#1679)
- the jsonc parse adapter gives Hone's own tree and sits in the kernel (#794) (#1681)
- each walker check test writes out the input it prepares the check with (#1685)
- a plugin namespace off the namespace shape is refused at each schema that reads it (#1686)
- the exception-baseline upgrade test types its parser mock (#1694)
- the JSON reader names itself as the parser its words come from (#1568)
- git's failures and the upgrade's own file failures are typed, and only the report words them (#1699)
- the execution port, install root and temporary directory give typed failures, and only the report words them (#1700)
- item folder readers return typed faults (#1701)
- the catalogue and version 2 names readers return typed faults (#1702)
- records: the records readers and the why chain give typed faults, and only the report words them (#1703)
- the version 1 exceptions folder gives typed failures, and the report words them (#1704)
- settings: the settings file reader gives typed faults, and only the report words them (#1705)
- upgrade: the version 1 settings and team layout give typed faults, and only the report words them (#1706)
- eslint: an ESLint piece and the plugins built from it give typed faults, and only the report words them (#1707)
- the ESLint runner's failures are typed, and only the report words them (#1708)
- runner loading and answer failures carry typed cases (#1709)
- why a projection is left out travels as a typed cause (#1710)
- content-files: rule set cases, examples and installed pieces return typed faults (#1711)
- settings: a refused edition or setting is one typed refusal, judged in one place (#1712)
- upgrade: the version 1 projection and undo failures are typed, and "run it again" has one owner (#1713)
- oxlint: type the Oxlint runner's failures (#1714)
- measurement: type the measurement child's failures (#1715)
- engines: a named piece's declaration and the version 1 rule set reader give typed cases, and only the report words them (#1716)
- command tests check the case and its data, and each entry words its own typed failure (#1717)
- command-line arguments and standard input give typed problems, and only the report words them (#1718)
- packaging: type the lock faults (#1719)
- packaging: the package build gives a typed failure, and only the printer words it (#1720)
- packaging: type the packing failures (#1721)
- packaging: type the recipe example failures (#1722)
- packaging: type the catalogue page failures (#1723)
- packaging: type the declaration refusals, emit failures and publication problems (#1724)
- the install proof returns typed failures that one printer words (#1725)
- the self-check gate line and the speed baseline's refusals are typed cases, worded by the report (#1726)
- the architecture guards' source readers return the ports' own failures (#1727)
- the repository pages reader returns Git's and the file port's own failures (#1728)
- the installed version's refusal is its refused fields, the manifest port carries Node's words, and argument problems hold no untyped words (#1729)
- conformance hands its setup problems to the front door as data (#1730)
- rule sets declare their own failures, and the front door words them under their own context (#1731)
- the catalogue declares its own failures, and the front door words them under its own context (#1732)
- Git, file, settings, engine and command-line failures each belong to their own context, and the shared union goes (#1733)
- a load failure that names the settings file carries it as data (#1734)
- hone authorise says --file takes one file, and its readers have plain verb names (#1735)
- the install proof's tests catch each step and fault it names, and its readers have plain verb names (#1736)
- files the type checker left out say what it refused or why it stopped, as data (#1737)
- the published manifest takes the JSON reader's typed answer (#1741)
- walker: pay typescript-parse.test.ts's debt records (#1747)
- call createCarriedDebtAtBase directly in its six tests (#1748)
- packaging names its helpers for what they map, and proves bundled package code is named (#1750)
- enforce indexed and optional value safety throughout Hone (#1419)
- one builder wires the package build for every script that runs it (#1765)
- say a judgement departure stays with its review decision (#1767)
- pay the walker helper pieces' debt records (#1775)
- pay rule-set-files.test.ts's debt records (#1776)
- snippet cutting has its own module, and one alias names a runner's outcome (#1778)
- the ESLint runner asks one question for all its files (#1781)
- infer it.each rows in the domain and application tests (#1787)
- infer it.each rows in the content, engine and git tests (#1788)
- infer it.each rows in the printed report's tests (#1789)
- infer it.each rows in the upgrade tests (#1790)
- check Hone for conditions that always go one way (#1798)
- eslint: read each projection file the run asks about by itself (#1803)
- run: engines stop reading answering, and composition stops holding run logic (#1804)
- walker: type the walker's piece and tool faults (#1753)
- content-files: type the absent symptom catalogue and drop the edition sentence (#1754)
- walker: random-call and direct-global-use share one reading of the globals they confine (#1820)

## 3.1.0

### Breaking changes

- walker pieces: rename `check.createCheck` to `check.createPreparedCheck`, read settings with `readCheckSetting`, and declare each list setting's `kind` in `piece.json` (#1577)

### Features

- build a rule set name from text with createRuleSetName, no cast (#1200)
- build a clause id from text with createClauseId, no cast (#1201)
- build a discipline id from text with createDisciplineId, no cast (#1203)
- record-debt and prune-debt write the projection after they change records, so the next command never meets a stale one (#1219)
- build a clause address from its written text with createClauseAddress (#1220)
- checks receive the files changed since the base revision (#1217)
- record-debt records every finding, with no base (#1250)
- set forfeiture per check with forfeitureOverrides (#1252)
- hone authorise writes the projection after it writes or repoints a location (#1272)
- the speed tool takes the sample settings it measures with as an argument (#1228)
- a piece declares its check's scope, and the walker applies it (#1248)
- drawer-names edition 2 flags testing and fixtures folders (#1282)
- test-body edition 4 flags calls inside an array or object passed to expect (#1284)
- the speed tool counts each side's Oxlint launches once, untimed, before the pairs, and reports them (#1286)
- write scoped checks into their own ESLint blocks (#1278)
- write scoped checks into their own Oxlint overrides (#1279)
- import-or-require edition 2 reads the written import, not the line (#1319)
- settings declare fixture folders under conventions (#1327)
- the run sets fixture files aside and reports each fixture folder (#1331)
- a walker check flags production code importing a fixture (#1333)
- Hone declares its fixture folders in place of its fixture excludes (#1334)
- the ESLint runner words its own not-included and unconfigured instructions (#1335)
- call-inside-an-assertion edition 4 flags a call anywhere in the value expect reads (#1376)
- test-steps-run-together#test-body flags arrange, act and assert run together (#1381)
- value-built-twice#test-body flags a call repeated with the same written-out arguments (#1384)
- part-of-a-value-asserted#test-body flags toMatchObject and expect.objectContaining (#1386)
- value-outside-its-test#test-body flags a module constant only one test reads (#1387)
- --repo defaults to the current folder (#1249)
- each recipe example is an item of its own, with its own page (#1481)
- speed-baseline: print a line as each phase ends, so a cancelled job shows where its time went (#1484)
- hone upgrade moves a team recipe's examples to files of their own (#1490)
- note and prune a fixtures name that matches no folder the run checks (#1515)
- eslint: five test-body checks gain ESLint pieces over no-restricted-syntax (#1531)
- carry every runner failure and print one load failure line each (#1517)
- a refusal carries its load failures and prints one line for each beneath it (#1518)
- an upgrade refusal keeps every failure that stopped version 1's run (#1553)
- conformance: each check that reads generated proves it in its own examples (#1566)
- an authorised location for name-off-its-casing names the names it answers (#1564)
- report: name each part a partial run left, just above its verdict (#1597)
- report: an actionable-with-counts output that lists what needs doing and counts the rest (#1598)

### Fixes

- baseline a release's speed against the newest stable release, not a pre-release (#1182)
- distinguish empty Managed Agent error lists (#1176)
- raise a debt count on an untouched file to what it answers, so a tightened or upgraded check is baselined where it grows, and drop held (#1214)
- the speed gate prunes stale debt while preparing each side, so its sample starts green (#1227)
- surface Oxlint file-open reasons in Hone checks (#1238)
- qualify team checks in debt comparisons (#1173)
- qualify team whole-symptom debt comparisons (#1239)
- record-debt writes no second debt beside one the run refused only for its carried standing (#1225)
- write records under the records folder composition hands in (#1233)
- Oxlint's not-included line names the config, rules and files of the first override after the projection (#1273)
- an Oxlint run on POSIX passes up to 256 KiB of file arguments per launch (#1271)
- test-body: edition 4 reads propertyVal's expected value; edition 3 follow-ups (#1292)
- eslint: the checks block leaves every config root's typed files out; run hone project and commit the result (#1295)
- walker: a reference spelt with another case is judged under the tracked spelling (#1297)
- test-body: merging-objects fix text asks for the whole expected object (#1300)
- records: a location bound to a target its check's edition does not report says which edition does (#1298)
- recipe-example bindings carry the scope their piece declares (#1293)
- toolchain: a repository on TypeScript 7 is told how to run every check (#1308)
- settings: earlier layer forms point at the upgrade; one refusal per repeated folder; stubbed globals leave machine reach (#1313)
- test-body: a repository with no tsconfig alias lists no files for its bare specifiers (#1315)
- package: dead-link reading follows markdown for four fence and span cases (#1316)
- catalogue: each check reads its forms from the walker piece that implements it (#1322)
- name what the ESLint not-included line judged, and basePath (#1251)
- run rule content holds each rule set in effect on its own (#1346)
- a lint script in a subshell keeps its closing parenthesis out of the last word (#1432)
- rule content readers hold no silent or unreachable miss (#1433)
- walker: keep SQLite mock identities distinct (#1416)
- scope pre-push tracked changes to the selected package (#1415)
- refuse a version 1 settings key or flag like any other (#1434)
- the misnamed-disable rule reads comments through ESLint's own contract (#1435)
- walker: the one-test-constant form reads each file's identifiers once (#1449)
- upgrade: drop a version 1 namespace no selected check draws on, refusing only when a team config still names it (#1453)
- install-proof: launch command shims on Windows through an escaped command line, and run node from the running node (#1457)
- eslint: an unread reused source can't back a selected check (#1460)
- a peer that is installed but won't load is told to reinstall, not to add a version (#1471)
- messages name a doc page, never a step or section number (#1486)
- upgrade's named configuration run names a missing typescript-eslint plugin beside eslint and its parser (#1510)
- the architecture import tests read no build output (#1535)
- the upgrade writes the team's settings back in their own layout, keeping stated settings and order (#1552)
- clock-sources: choose each binding's patterns once and state edition 2's limits (#1567)
- upgrade: a malformed object form of layers reads as malformed in check, and each hand-over in the version 2 upgrade is proven (#1574)
- projection: one entry per line in hone.eslint.mjs; run hone project and commit the result (#1595)
- keep projection remedies near the check verdict (#1593)
- no fixture folder is set aside until a repository declares it (#1614)
- conformance: a runner's conform holds several checks to the same cases at once (#1582)
- speed-baseline: project again after recording debt, so a 3.0.0 baseline can be set up (#1620)
- walker: checks a repository hasn't adopted no longer cost time, and a closing doc comment is not read as code (#1621)

### Other changes

- run contributor Vitest tests on Windows (#1172)
- separate ESLint projection from the v3 settings rewrite (#1160)
- prove the git port's tracked and untracked paths against real git (#1215)
- map every version 1 report section to its version 2 name (#1204)
- name testFiles.folders as the way to declare a test folder (#1206)
- Oxlint plugins reuse typescript-eslint's rules by a static import (#1216)
- move the printed report, records folder and command line tests off repoPathOf (#1221)
- hand the exception layout its file and folder from start-up (#1230)
- build the ESLint projection paths once at the runner's start-up (#1235)
- build rule set names, clause ids and addresses in domain tests with their constructors (#1222)
- build rule set names and clause addresses in records tests with their constructors (#1223)
- build rule set names and clause addresses in composition and operations tests with their constructors (#1224)
- build repo paths in the last domain tests with createRepoPath (#1229)
- prove Oxlint works at the typescript-eslint floor (#1169)
- the configuration run passes one request, with no one-line curry (#1253)
- remove unused names from the printed report, records folder and content files (#1255)
- remove unused names from the application layer, composition and delivery tests (#1256)
- build records-change test paths with createRepoPath (#1269)
- absoluteWithin becomes createAbsolutePath, its cast under one authorised location (#1270)
- remove unused names from engines and the version 1 file adapters (#1254)
- ADOPTING says how Hone reads each tool's off-switches (#1277)
- drop version-two-record-debt-natives, whose cases the ESLint-level and unit tests prove (#1281)
- build rule set names, clause ids and discipline ids in application and delivery tests with their constructors (#1257)
- rules: test-body checks have four editions (#1289)
- build repository paths with createRepoPath in application and operations tests (#1283)
- infrastructure: build rule set names, clause ids and discipline ids with their create functions (#1258)
- rules: test-body limits sit on the checks they belong to (#1291)
- build the runner and upgrade proof test paths keyed, not by position (#1260)
- infrastructure: build the last repo paths with createRepoPath (#1290)
- rule-set: remove ruleSetNameOf, clauseIdOf and disciplineIdOf (#1259)
- build repository paths with createRepoPath in the remaining application tests (#1296)
- typecheck reports unused names in Hone's own source (#1301)
- run each ESLint major once in the checks conformance and runner integration tests (#1294)
- walker: prove code lines go unbuilt when no code-lines piece applies (#1309)
- strict: cd3-extends keeps only what real extends resolution needs (#1314)
- walker: code text builds blank spans without mutation; plain-verb names (#1312)
- Hone runs call-inside-an-assertion edition 4 on itself (#1317)
- walker: strictness-weakened names, line wording and per-test stubs (#1320)
- walker: the TypeScript toolchain reads tsconfigs and resolves modules in Hone's model (#1328)
- settings: the settings context owns landing-revision-required (#1330)
- write the version 1 samples and the team rule set in their tests (#1310)
- report: findings, measurement and the ESLint plugin find checks through rule content (#1332)
- records hold identities and resolve through rule content (#1336)
- distinguish a missing toolchain peer from a bad package config (#1329)
- tidy the runner-module loaders added for the vendor boundary (#1337)
- tidy the version 1 ESLint measurement (#1339)
- name a passing proof check and write the done commands once (#1341)
- upgrade mappings hold identities and read held checks (#1343)
- the run builds rule content once, and one shape names checks to resolve against (#1344)
- one check-site lookup, and checks looked up on the observed mechanism (#1347)
- the run carries its rule content and its check engines apart (#1348)
- version one names refuse the first clause in selection order, in linear time (#1349)
- checks are looked up through rule content, and engines through the run that holds them (#1350)
- rule content answers the checks of a clause, and one owner answers a check's engine bindings (#1375)
- ESLint is imported statically, checked installed before its runner loads (#1342)
- the run's rule content is built once and holds the run's catalogue (#1393)
- one owner decides which placed records are debt (#1396)
- upgrade reads version 1 clauses through its own port (#1394)
- pay application test debt before the catalogue drops clauses (#1398)
- pay domain test debt before the catalogue drops clauses (#1399)
- pay infrastructure test debt before the catalogue drops clauses (#1400)
- the symptom catalogue holds no clauses (#1404)
- pass the installed settings path to base comparisons (#1417)
- runner: delete the version 1 runner protocol (#1425)
- a clause address owns its identity, and one name prints a check address (#1407)
- the version 1 selection and names read into clause indexes once, at their boundary (#1421)
- hold the settings, run, report and command line closed lists in the house form (#1426)
- the install layout owns its src, engines and runner folder names (#1428)
- hold the runner and engine protocol closed lists in the house form (#1430)
- composition: build repo paths with createRepoPath (#1263) (#1431)
- the upgrade reads one version 1 content per proof, and the plugin build one root (#1422)
- prove the packed testing declarations on TypeScript 4.8 (#1411)
- walker: share the import origin reader (#1414)
- load landing readers through the runner boundary (#1340)
- keep unchecked records out of projection misses (#1409)
- domain: repo-path-of.ts is gone; the records join is checked, not cast (#1436)
- projection-type proves Hone's declarations in one program per ESLint line, resolution and form (#1440)
- upgrade owns the version 1 base mapping and readers (#1437)
- packaging: the package build's shipped sources, staged bundle and output each sit in their own module (#1441)
- records: a records file's rule set is read back from rule-set facts (#1448)
- eslint: a reused rule its source does not hold reads the same everywhere (#1450)
- eslint: drop the unused reused-rules loader; the plugin build test names which rule it built (#1451)
- packaging: the version 2 plugin modules test reads each piece's settings from one place and asserts whole values (#1452)
- install-proof: proof command port types sit beside their adapter (#1459)
- ports and factories that read no request take none (#1461)
- the install root lives beside the install layout, and its failure counts folders plainly (#1462)
- eslint: prove ten untested behaviours of the named ESLint run (#1427)
- hold the catalogue and rule set closed lists in the house form (#1429)
- cut upgrade-command.integration to its tool-owed cases (#1456)
- settings and config files ask the rule set for its owner, file root and reserved names (#1474)
- eslint: native exception scanners keep only the named run's paths (#1475)
- the ESLint plugin build's success case is proved over stubs (#1476)
- engines and conformance ask the rule set where its checks and files come from (#1479)
- page generator tests prove the data reaches the page, not the template's wording (#1480)
- pages point at package.json for versions, ranges and pins (#1483)
- every git command in version-two-adopter names its scratch repository (#1487)
- load failure tests check the case and its fields, not the sentence (#1491)
- every adopter test names its scratch repository in every git command (#1492)
- it.each rows in the ESLint and protocol engine tests are inferred, with no row type declared inline (#1494)
- runner failures, finding notes and script advice check the case and its fields, not the sentence (#1495)
- record line tests check the reason and its fields, not the sentence (#1498)
- it.each rows in the content-files, hone-config-file and command-line tests are inferred, with no row type declared inline (#1501)
- assert exception records whole and infer their rows (#1502)
- the execution port's thrown errors, launch outcomes and timeout snapshot are proved (#1503)
- infer it.each rows in the domain, application, composition and delivery tests (#1505)
- remove the route-brackets fixture and the config entries that named it (#1507)
- infer the checks runner integration test's rows and write single-reader values in their tests (#1509)
- upgrade refusal tests check the refusal and its fields, not the sentence (#1511)
- it.each rows in the walker engine tests are inferred, with no row type declared inline (#1512)
- prune the fixtures name route-brackets, which matches no folder the run checks (#1520)
- a repository that format-checks hone.config.json runs its formatter after Hone writes (#1527)
- exception record, install proof and adopter upgrade tests check the data, not the sentence (#1523)
- match the data in changelog, speed command and upgrade success tests, not the sentences (#1524)
- the checked tree is the one source of nested Hone folders for a version 2 run (#1533)
- help, chain, symptom and report line tests check the data, not the sentence (#1528)
- move the version 1 ESLint projection under upgrade, over the runner's projection (#1563)
- upgrade: every version 1 run refusal takes its heading from one mapper (#1565)
- the version 1 names reader returns typed faults, and only the report words them (#1560)
- the file-wide repair is keyed by how the landing held the file (#1569)
- file-system: tie fresh scratch folders to the paths returned (#1570)
- one builder publishes the rule sets a run uses (#1571)
- the reviewer agent runs on Claude Opus 5.6 (#1592)
- record the applied agent definitions (#1594)
- the version 1 content answers for Hone's catalogue (#1579)
- a selected check is held by its address (#1580)
- each engine reads a piece's own settings in one place (#1578)

## 3.0.0

### Breaking changes

- moving from version 2 to version 3 takes the steps in [MIGRATING.md](MIGRATING.md#21-moving-from-version-2-to-version-3), section 21
- authorised casts bind the target type the cast check reports (#717)
- declare layers as an ordered list of named layers, each with a role (#744)
- refuse a --base-revision outside the branch's history, naming --target (#893)
- a root run leaves out folders that hold their own hone.config.json (#1033)
- rename the di-discipline and test-discipline lenses to ports-handed-in and test-structure (#1057)
- name Hone's five published walker and testing helpers with plain verbs (`folderScope` is now `mapFileToFolderScope` and `editionReaches` is now `mapEditionToReach` in `@hailstails/hone/walker`; `repoPathOf` is now `createRepoPath`, `checkUnderTestOf` is now `readCheckUnderTest` and `checkConformanceOf` is now `runCheckConformance` in `@hailstails/hone/testing`) (#1056)
- name the walker contract's members with plain verbs (#1064)
- a walker check's load failure names the engine `walker`, where version 2 named it `audit` (#679)
- a finding line, the symptoms section and hone explain name each symptom's own page (#1165)
- a team rule set's own principles, rules and cases resolve by name, owned by their rule set (#1168)
- keep each rule item's facts in its own JSON file beside its page (#1158)

### Features

- report exclude entries that match no tracked file, and remove them with prune-debt (#792)
- clock check edition 2 sees performance.now, process.hrtime and the timers (#755)
- strictness-weakened: judge the configs a tsconfig.json references at edition 3 (#678)
- accept no-new-findings as the forfeiture setting in hone.config.json (#702)
- write findings counts on the debt record-debt writes, and let a lowered count pass no-new-findings (#723)
- let prune-debt lower a debt record's findings count that fell, and write a missing one on an untouched file (#739)
- records: prune-debt removes a stale authorised location (#800)
- records: hone authorise --repoint replaces a location's evidence (#806)
- judge no-new-findings per check across the changed files (#761)
- list an over-counted debt record as stale, and let record-debt and prune-debt lower it (#818)
- test-body: flag an expected value built from a template at edition 3 (#698)
- test-body: flag a call passed to expect as call-inside-an-assertion (#785)
- select the ambient-randomness check on Hone (#696)
- find a unit test touching the machine (#720)
- ESLint runs need typescript-eslint only for the checks that reuse it (#804)
- measure from a target's branch point with --target or the target key (#848)
- add createAbsoluteRoot, checked at run time with no cast (#994)
- support typescript-eslint from 8.58.0, held by a tested floor line (#1025)
- a check reads the declared layers, and is refused when none are declared (#1038)
- an inner layer importing an outer one is found (#1039)
- the speed baseline measures from a given baseline, with each side writing its own records (#1040)
- checks on authored code leave generated files to their outside party (#1046)
- authorised-location evidence names what it means, not a line (#1125)
- cover Jest mocks in existing check editions (#1129)
- write the projection's rule block once at the repository root and import it from every slice; run hone project and commit the result (#1133)
- a finding line names its symptom's correct uses (#1155)
- rule-set exports readRuleChains, the chain for a check, symptom, rule, case or principle (#1157)
- hone explain prints the chain of a check address, symptom, rule, case or principle (#1161)
- upgrade a team rule set's item facts into JSON files (#1166)

### Fixes

- records: keep unmapped version 1 base entries and judge their carried records unjudged (#695)
- test-body: read a paths alias from the tsconfig that governs the test file (#671)
- walker: read literal and comment contents as non-code in line checks (#851)
- an Oxlint disable in an unrequested file is a tool failure, not a throw (#870)
- load only the reused ESLint and typescript-eslint rules a check reads (#884)
- record debt for findings answered only beside debt, so record-debt counts what no-new-findings observes (#900)
- resolve each file's ESLint configuration once for all its rule states (#939)
- say what CI runs on push events, declare --forfeiture once, and move version 1's assessment schema out of version 2's settings (#892)
- a base without hone.config.json leaves forfeiture to a later change (#904)
- list a run's symptoms in one pass over its findings (#1032)
- read git from a package --repo on the package's own paths (#1034)
- a carried location goes stale once other records answer every party its file reports (#1054)
- keep JSX prose out of the Walker code view (#1024)
- refuse published queries of dropped declaration values (#1053)
- report one untracked TODO per line (#1063)
- compare a hone.config.json change under no-new-findings like any other change (#1112)
- compare team rule set checks under no-new-findings like Hone's own (#1113)
- judge whole-symptom debt under no-new-findings only where it must be a ceiling, and replace it with counted debt per check (#1114)
- record-debt names each check that grew past its landing total under no-new-findings (#1115)
- name the installed version, not version 2, in the upgrade's output (#1118)
- name every walker piece on version 2 contract names in one run (#1116)
- print portable prune-debt remedies (#1107)
- count measured findings on carried debt (#1108)
- name a walker piece's old contract member even beside its new one (#1132)
- count each inline exception debt holds under no-new-findings, so a touched file passes without paying it (#1137)
- baseline a change that replaces a file-wide directive with line-scoped ones under no-new-findings (#1138)
- say record-debt writes a replaced file-wide directive's count, and prove prune-debt raises it (#1142)
- write a debt record's held inline exceptions, and raise its count by them only once, while it has no held (#1144)
- repository pages link only what the repository holds, and rules name no recipe (#1156)
- let release-pull-request promote a pre-release with nothing merged since it (#1179)

### Other changes

- remove version 1's unused report verdict (#667)
- give the prune-debt script in the team rule set upgrade step (#684)
- name the speed tool's units with plain verbs and keep one lockfile list (#683)
- put decided answers on their TypeScript pages and stop the install proof pinning page prose (#676)
- name upgrade's record commands in Hone's words (#673)
- remove unused test imports (#680)
- select Hone's built checks on Hone itself (#686)
- rule content answers checks, recipes, cases and named bans by identity (#711)
- keep one rule-site contract, Hone's own (#716)
- rules: state the computed-key, .call and globalThis forms the test-body checks miss (#669)
- rule-sets: a rule set carries its own facts (#741)
- write each load failure's printed fields once (#699)
- say record command throughout upgrade's record commands (#712)
- move upgrade's team layout import rewriting into upgrade (#731)
- write the install layout once, in install-layout.ts (#700)
- answer recipe examples, indicated points and a symptom's checks from rule content (#788)
- site findings and native exceptions through the run's check engines (#745)
- find checks by the rule set each caller holds (#752)
- read checks by clause from one map (#765)
- double the package build's ports with written-out stubs (#740)
- resolve the install root with one mapping for every entry (#718)
- pin Hone's runtime dependencies and publish caret ranges from the pins (#813)
- records: records place and inherited kinds come from the rule set (#750)
- pay the debt in the version-chosen, version-two-needed and split-records command tests (#832)
- run prune-debt through a package script (#834)
- name Hone's own test doubles by the taxonomy and drop the stale version 1 record (#668)
- tag run's load failure by the context that owns it (#767)
- upgrade: version 1 and upgrade files ask the rule set (#762)
- group ESLint namespace rules per source (#756)
- run install-proof commands through the host execution port (#743)
- measure version 1 in upgrade through the ESLint adapter's projected run (#751)
- pay the anchor parity test debt and remove the TypeScript floor scan (#808)
- pay the ESLint conformance test debt (#814)
- remove the public type declarations policy test (#823)
- pack and compare the package through their own units (#825)
- hand the packaging commands their build, packer and comparison as ports (#826)
- ESLint pieces take reused rules from the loaded toolchain (#789)
- run record-debt and project through package scripts (#842)
- deps: resolve cross-spawn to 7.1.2 for the Windows injection advisories (#901)
- native-debt repositories sit beside the source checkout, so a source run imports the plugin on Windows (#885)
- package build tests assert the build's result, with fresh doubles per test (#872)
- hold that an Oxlint run needs typescript-eslint only for a check that reuses it (#894)
- install proof reads each consumer's files from its own folder (#871)
- derive the speed tool's lockfile list from its one table and name its types with its verbs (#874)
- touched-set stubs answer with vi.fn, and the engine double says stub (#869)
- repoint and recount records through one per-file field change (#876)
- deps: pin vitest at 4.1.12 for the @vitest/mocker advisories (#902)
- name the exact dependency pins as pins, not ranges (#873)
- formal agent reviews, and agent definitions on workload identity (#875)
- start agent runs only for the owner and the author bot, and build only issues they wrote (#909)
- decide once whether a set of records answers in debt's place (#911)
- hold records-by-place's unknown-check case, and type the identity place by its kind (#908)
- catalogueNameOf becomes createCatalogueName, narrowed with no cast (#910)
- prove a check's symptom held once when the run loads its checks (#936)
- rule content answers a symptom by identity (#937)
- answered files take what a record answers at its file from answering's reach (#942)
- build editions with createEdition, and write the editions code introduces checks in (#933)
- build editions in arrange in the walker check tests, authored-class-or-this to process-global (#934)
- build editions in arrange in the walker runner tests and the later walker check tests (#944)
- build editions in arrange in the ESLint, Oxlint and protocol engine tests (#949)
- resolve the base once, and hand each reader only the commit it reads (#840)
- say what moving from version 2 to version 3 takes (#1010)
- point the shipped review lenses at a 2.x repository (#896)
- record the applied agent definitions (#907)
- name base standing's mapping and listings, and compose it in the domain (#895)
- add the bound-result script, and bind what each packaging act gives back before asserting it (#943)
- release: bind what each act gives back before asserting it (#965)
- commit-subject: bind what each act gives back before asserting it (#972)
- pull-request-title: bind what each act gives back before asserting it (#973)
- install-proof: bind what each act gives back before asserting it (#974)
- architecture: hold the layer directions as import boundaries (#975)
- build editions in arrange in the application, composition and operations tests (#950)
- build editions in arrange in the delivery, printed-report, content-file and upgrade tests (#951)
- write the rule-set reader's discipline and piece files out as text, and build editions in arrange (#957)
- remove editionOf and its cast, and declare the static edition beside createEdition (#958)
- move the Oxlint and protocol tests off repoPathOf (#960)
- move the protocol plugin-rules case tables off repoPathOf (#961)
- move the walker tests off repoPathOf (#964)
- build ESLint runner test paths with createRepoPath (#970)
- give syntaxNodeCheck the debugger-statement predicate in its tests (#971)
- build the ESLint runner and config-lookup test paths with createRepoPath (#977)
- build ESLint findings, exceptions, projection and toolchain test paths (#982)
- build discipline-exceptions test paths with createRepoPath (#984)
- build the disciplines, config, upgrade, content and git tests' paths in arrange (#985)
- build the application tests' absolute roots with createAbsoluteRoot (#1000)
- build absolute roots with createAbsoluteRoot in the command-line, content-files, records and node adapter tests (#1002)
- build absolute roots with createAbsoluteRoot in the exceptions, settings, upgrade, report and git adapter tests (#1003)
- build absolute roots with createAbsoluteRoot in the engine tests (#1004)
- build the domain, operations, composition and delivery tests' roots with createAbsoluteRoot (#1005)
- build the speed baseline tests' roots with createAbsoluteRoot (#1006)
- remove absoluteRootOf now that every caller builds with createAbsoluteRoot (#1007)
- remove the domain's unused imports and locals (#946)
- build the upgrade's settings and projection paths at start-up (#996)
- build the records folder path once at start-up (#998)
- build the version 1 settings and exceptions paths once at start-up (#1009)
- adopt Hone in one, several or all packages of a monorepo (#1035)
- time a whole-repo check on release pull requests and on request (#1041)
- time release pull requests by the title the release steps give them (#1066)
- record the applied agent definitions (#1048)
- show teams how to ban packages with Hone (#1052)
- choose no speed baseline when no release holds the sample settings (#1069)
- say what Hone aims for and does not aim for in contributions (#1075)
- give the pre-push hook line for no-new-findings and say touched debt is held to its count (#1111)
- say a walker check's load failure names walker, not audit, in 3.0 (#1119)
- clarify when record-debt writes on changed files (#1128)
- regenerate ESLint projections when upgrading to v3 (#1154)
- use a drive-qualified root for Oxlint runner findings (#1171)

## 2.3.0

### Features

- print finding counts before the verdict (#646)
- resolve the base for pre-push checks (#664)

### Fixes

- keep the selected check owner in findings (#631)
- make report page links open from the adopter repository (#628)
- report files the upgrade could not restore (#626)
- isolate temporary indexes for speed baseline reads (#632)
- keep Oxlint bulk suppressions from pruning live debt (#635)
- fit more Oxlint targets in Windows launches (#636)
- report baseline worktrees left registered after a failed checkout (#649)
- require the speed baseline target revision (#656)
- read ordinary ESLint package scripts (#650)
- render LF and CRLF the same in Walker snippets (#652)
- report unmatched upgrade projections without guessing (#655)
- resolve Walker test receivers at the reference (#662)
- report Oxlint options in package scripts (#663)

### Other changes

- record the applied agent definitions (#457)
- agents pull roadmap work and own it by label (#558)
- record the applied agent definitions (#613)
- test the Claude WIF exchange on main (#634)
- resolve recipe checks by qualified address (#629)
- pay down native adopter setup debt (#630)
- use version 2 settings and records on check pages (#627)
- authenticate managed agent sessions with workload identity (#660)
- move decided TypeScript guidance to its owning pages (#647)
- carry the void forEach ruling into Functional iteration (#658)
- remove the catalogue-wide engine list (#665)

## 2.2.0

### Features

- emit a typed ESLint projection on request (#509)
- add opt-in Oxlint support for TypeScript checks (#511)
- add a no-new-findings check against counted landing debt (#512)

### Fixes

- leave Hone's compared projection outputs out of every engine's judgement (#503)

### Other changes

- hand the engines stage only what it reads, and prove its mappings on their own (#502)
- the reviewer looks at quality first and holds bug and test findings to ordinary use (#507)
- narrow the named engine port (#506)

## 2.1.0

### Features

- the projection leaves out the declaration Hone writes; run hone project and commit the result (#499)

### Fixes

- a clause-wide carve-out upgrades to debt by file (#496)
- check and upgrade a workspace with ESLint only in its packages; adopters run hone project (#497)

## 2.0.0

### Breaking changes

- Hone supports the latest release of each ESLint major (#230)
- move the repository into named layers (#318)
- speak the named model in the walker, rule-set and testing entries (#415)
- an authorised location binds what its symptom declares, and boundary records go (#477)
- hone upgrade runs the record tools and ends in a passing check (#478)
- hone upgrade carries no names from 2.0 prereleases (#483)
- findings reach recipe examples through symptom, case and rule (#484)

### Features

- every check has one address in the catalogue (#206)
- a version 2 config reader gives the same reading as version 1 (#207)
- a records reader for the five kinds under hone-records (#211)
- which findings each record answers (#212)
- one ESLint plugin whose rule ids name the symptom and the check (#213)
- an import finding names the import that raised it (#217)
- a record may name one check, and doubly held debt is paid (#216)
- the lines a version 2 run prints, and their contract (#214)
- version 2 load failures and help text (#220)
- version 2 load failures narrow by type, and one chooser picks the run path (#221)
- a hit and a native exception may name their check (#222)
- a version 2 ESLint runner that reports by symptom and check (#224)
- hone check runs on the version 2 files behind one chooser (#225)
- version 2 records are written and removed by command (#228)
- record-debt, prune-debt and authorise run on a version 2 repository (#233)
- map version 1 settings and records to version 2 values (#240)
- write version 2 settings and rewrite the team config's projection import (#243)
- a carried record stands when the base held it as a version 1 entry (#241)
- read the head's version 1 entries as inputs to the upgrade mapping (#242)
- answer version 1 file carve-outs through the moved governance (#245)
- version 2 conformance runs through the checks runner's conform (#247)
- the version 1 engine pass hands the oracle its raw findings (#248)
- debt carried from a version 1 file carve-out stands when the base held that entry (#249)
- write the upgrade's files with rollback and remove version 1's files in order (#253)
- compare a version 1 report with a version 2 report for the upgrade proof (#252)
- the upgrade proof plans, writes, runs both versions, compares and rolls back (#255)
- version 2 hone project (#256)
- hone upgrade (#258)
- compile each ESLint major alone, behind its own boundary (#238)
- version 2 runs repositories with package-level lint configs (#261)
- version 2 runs repositories that declare eslintConfigRoots (#262)
- hone upgrade carries a repository's ESLint slices to version 2 (#264)
- a version 2 projection declares its type (#271)
- carried records follow the forfeiture setting when no base is given (#285)
- record-debt answers the native exceptions a debt record can hold (#292)
- an ESLint rule id is the check's address (#301)
- the ignore line names both routes, and an excluded file prints none (#302)
- version 2 prints its report sections in kebab-case (#303)
- version 2 calls the failures-only report output actionable (#304)
- scripts is a categorical folder name (#306)
- tests and values are categorical folder names (#307)
- register checks by name in version 2 (#338)
- hone upgrade prints its record lines and the proof's finding count (#342)
- hone upgrade turns a clause-wide carve-out into not-adopted checks (#348)
- detect process global access (#359)
- detect ambient random calls (#360)
- detect throws in production units (#361)
- detect prose in TypeScript comments (#362)
- detect global patches and stub answers in hooks (#363)
- detect floating versions and fetched tools (#364)
- ci: stable managed agents build, triage and review, invoked from issues and pull requests (#409)
- ci: review draft pull requests and hand review findings back to the builder (#428)
- ci: reviews run from main and post as rin-reviewer (#430)
- agents: triager weighs issues against ordinary use (#431)
- keep team records in their rule set's records folder (#390)
- record, prune and authorise on team rule set addresses (#408)
- hone upgrade converts a team rule set from its version 1 layout (#424)
- agent-detached label stops agent reviews and hand-backs on a pull request (#437)
- release: fold a stable release's pre-release changelog sections into one (#351) (#405)
- detect Vitest test call aliases (#385)
- detect debugger statements (#386)
- detect ambient browser dialogs in edition two (#388)
- detect conditional and todo tests in edition two (#389)
- detect exports from test files (#392)
- detect type declarations in test files (#393)
- detect empty error handlers (#394)
- detect built units called in place (#395)
- detect assertions outside test cases (#396)
- detect tests reading code or prose as text (#397)
- detect unread function parameters (#398)
- declare which files are tests with testFiles in hone.config.json (#434)
- the generated checks page shows each check's engines (#407)
- an engines stage measures in a child process, so a rewritten config takes effect (#464)
- a local speed baseline compares hone check CPU time against a pinned revision (#454)

### Fixes

- the vendor import scan no longer reads other tests' scratch output (#254)
- the confinement guards read imports from syntax, not text (#251)
- each cause version 2 cannot run yet prints a true line (#260)
- every version 2 finding names its check (#265)
- the upgrade keeps the verdict of a repository that selects some disciplines (#267)
- the upgrade writes an authorised location at the checks it answers (#266)
- the upgrade's proof measures against the tree it found (#268)
- the shipped ESLint plugin declaration keeps its default export (#275)
- an out-of-date projection is reported as out of date (#278)
- upgrade names directives that name no version 2 check (#280)
- a record is stale only where its checks were measured (#284)
- a folder with no settings file reports config-absent from every command (#297)
- hone --help prints version 2's help for a version 2 repository (#298)
- prune-debt drops a carve-out whose file the selection excludes (#322)
- record-debt inherits the debt of a file git sees renamed (#329)
- version-one-removal test compiles with D1's constructors (#336)
- hone upgrade carries a carve-out that only held up a native suppression as debt (#352)
- hone upgrade points a 1.x projection's plugin imports at the 2.0 modules before its version 1 run (#353)
- index records, measurements and declarations once instead of rescanning per hit (#365)
- record-debt refuses and names project when the projection is stale (#371)
- --repo refusal and help name hone.config.json, not disciplines.json (#370)
- upgrade proof counts the files it writes, mentions every version 1 file, and says what it compared (#373)
- ci: the agent job reads the session's list cost amount (#406)
- cap hook answer snippets at eighty characters (#401)
- detect Vitest environment stubs in edition two (#402)
- ci: the agent job streams session events through a file (#425)
- lead findings with their symptom and source (#378)
- explain the problem in walker test-body remedies (#381)
- report floating versions at their manifest declarations (#411)
- detect pnpx in workflow commands (#404)
- self-check: print the gate line as the run's only verdict (#419)
- treat workspace packages and subpath imports as own API in test-body logic (#427)
- share tracker reference parsing (#414)
- an answered finding line names the fix its finding line names (#426)
- records: record-debt new-file and left lines no longer ask for a reason of its own (#418)
- continue checks around nested Hone configurations (#384)
- self-check fails on findings and unrecorded native exceptions (#445)
- a moved file keeps its debt, and records follow renames (#447)
- type-declared-in-a-test spares a row typed only by imported types (#450)
- the child measurement replies on its own pipe, so adopter output can't break it (#476)
- a check's tests are given its binding (#490)
- a team rule set's carried records stand at the base (#491)
- the upgrade regenerates a stale version 1 projection (#492)

### Other changes

- shipped pages address rules, cases, symptoms and checks by name (#215)
- every indication points only at what its case owes (#218)
- version 2 runner owns the logic it shares with version 1 (#229)
- command-line handling and the checked tree have one home both versions use (#231)
- the suite drops an unshipped proof and repeated cases (#232)
- the version 2 run owns mechanism dispatch and outcome printing (#234)
- version 2 settings own the selection types, edition pin and default check settings (#235)
- move the version 1 record and settings readers under core/upgrade (#236)
- split the disciplines.json reader from selection logic and pay its test's debt (#237)
- move version 1 answering and the embedded run under core/upgrade (#239)
- the runner loader and the projection request leave version 1's reach (#244)
- ESLint conformance logic in its own version 2 file (#246)
- version 1's check outcomes leave the version 2 command line (#250)
- the version 1 engine pass against real ESLint (#257)
- clear eight self-check findings in recently merged tests (#259)
- remove the not-ready causes version 2 no longer produces (#263)
- the ESLint major imports test no longer reads other tests' scratch files (#269)
- fixture lint configs are not read as projection slices (#276)
- a version 2 adopter's whole use on one repository (#274)
- how to move a repository to version 2 with hone upgrade (#277)
- the inline-directive fixtures are text, and their debt is paid (#279)
- typed configs compile against the projection on each ESLint major (#272)
- the adopter tests expect what main prints (#281)
- self-check gates a version 2 repository by its run report (#283)
- package slices and config roots in version 2 (#282)
- one core value names every projection output (#287)
- the README teaches version 2 (#288)
- the adopting guide teaches version 2 (#289)
- links point at the version 2 headings (#290)
- the adopting guide's worked example and check table are pinned to the code (#293)
- the upgrade page covers what hone upgrade prints and refuses (#294)
- the upgrade page answers what a first adopter had to guess (#300)
- three check-command tests pay their test-body debt (#295)
- version 2 owns its command ports (#296)
- version 2 record files are named for their kinds (#308)
- generated is a top-level settings key (#309)
- why-chain-causal tests the chain code on written-out values (#310)
- the why chain's root field is rootEvidence (#311)
- a record names what it answers in answers (#312)
- delete tests/ and write what each test needs into the test (#319)
- each layer imports only inward, held by one direction test (#320)
- disable the authorised locations, exclude fixtures and rebaseline all debt (#323)
- put each test in the layer whose behaviour it asserts (#331)
- agent rules every Hone session loads (#330)
- tests hold the layers, step 2: fakes over ports and tests beside their units (#332)
- each brand is built by its own constructor over a static declaration (#335)
- pack releases on Linux and run CI's jobs side by side (#334)
- rule content, one named file per item (#333)
- the entries' wiring is proven by what it does, not by its source text (#340)
- format with oxfmt and drop Biome (#341)
- Hone upgrades itself to version 2 (#349)
- pages stop restating the code, and prose-pinning tests go (#347)
- retire the output contract doc and the test that pins it to the code (#376)
- run and report version 2 checks by name (#358)
- Claude works an issue labelled claude or a comment mentioning @claude (#380)
- a Claude Managed Agent works an issue labelled claude (#400)
- record the applied agent definitions (#410)
- share TypeScript throw detection (#399)
- read team rule sets from the version 2 layout and refuse the version 1 layout by name (#383)
- share anchored walker snippets (#429)
- record the applied agent definitions (#432)
- assess debt forfeiture in Hone's own runs again (#438)
- Hone's record tools run without asking (#442)
- record the applied agent definitions (#443)
- the upgrade proof decides its effects as data (#448)
- AGENTS.md holds the naming, test-layout and rules-over-checks rulings (#456)
- freeze the version 2 names (#449)
- the package plan finds every process entry by one convention (#463)
- leave Hone's own debt forfeiture to another run until 2.0 ships (#468)
- the ESLint integration tests prove only what real ESLint adds (#470)
- Hone's own check prints only what needs action (#471)
- records and checks refer to symptoms by address (#472)
- the upgrade names a script, formatting and workspace pins (#488)
- assess debt forfeiture in Hone's own runs again (#489)

## 1.5.0

### Features

- add the TypeScript symptom catalogue and its typed reader (#199)
- prune-debt removes paid debt on a file that still exists (#203)
- a finding names its symptom (#202)

### Other changes

- pages for principles, cases, rules, records and the TypeScript layer (#197)
- numbered rule pages point at the named pages (#201)
- the install-proof plan test holds no debt (#208)

## 1.4.0

### Features

- a CD-27 test-body-logic finding names the allowed form for what it flagged, and CHECKS.md shows each one, proven against every audit and ESLint clause Hone ships (#171)
- list paid ESLint debt as stale, and add hone prune-debt to remove the records of deleted files (#191)

### Fixes

- CD-41 function-length does not measure a test suite's describe body (#170)
- a CD-27 test-body-logic finding on JSON.stringify or JSON.parse points at CD-19 (#186)

### Other changes

- Hone's ESLint pieces observe sites through one boundary over ESLint's rule contract (#166)
- the ESLint runner reads lint messages and source lines through two units of their own (#177)
- CD-25 names stubs and spies with written-out answers as a unit test's doubles, and reads a double that needs behaviour as a finding (#180)
- hone check's measurement rules move from run-check into a unit of their own (#179)
- the ESLint runner reads its repository through readers named for what it asks, and its tests stub them (#181)
- CD-17, CD-27, CD-12 and the review lenses name a stub where they offered a fake clock or an in-memory fake (#188)
- hone check takes its selection through a repository, and its orchestration tests pass written-out objects (#183)

## 1.3.0

### Features

- debt records need no reason or why-chain (#147)
- record-debt skips files the ESLint projection cannot reach (#153)

### Fixes

- pass over a package.json script whose quotes do not pair, and list one naming eslint as an unreadable command-line-option (#139)

### Other changes

- keep Hone's own exception records in the split layout (#140)
- run CD-27 test-body-logic and the CD-3 clauses at edition 2, and record Hone's backlog as debt (#157)

## 1.2.0

### Features

- add CD-3 edition 2, judging the options a tsconfig.json resolves to through extends, and a required disk on the experimental audit WalkerRepository (#136)

## 1.1.0

### Features

- add hone record-debt, which writes an adopting repository's existing findings as reason-only file carve-outs (#132)
- ship a tightened check as a clause edition, with CD-27 test-body-logic edition 2 behind checkEditions (#133)
- keep exception records in a file per rule and kind, with hone split-records to migrate (#134)

### Other changes

- point the README badges and install text at the latest dist-tag (#129)
- build the package once on the release's environment and prove that tarball on Windows and Linux (#130)

## 1.0.0

### Other changes

- size each release by plain semver so a stable release leaves the zero major (#120)

## 0.1.0-pre.9

### Fixes

- publish zod, jsonc-parser and @eslint/plugin-kit as caret-range dependencies instead of bundling them (#125)

## 0.1.0-pre.8

### Fixes

- accept a leading --, print short package paths under pnpm and ship the changelog (#122)

### Other changes

- guide migrations through old-route settings, pnpm commands and exact pins (#121)

## 0.1.0-pre.7

### Features

- export folderScope and an experimental testing entry so a team can test its audit pieces from the package (#117)

### Other changes

- release: release on merge of the release pull request instead of a hand-pushed tag (#116)

## 0.1.0-pre.6

### Breaking changes

- let a clause be adopted with its mechanism not run, and remove assessment.waivedClauses and --waived-clauses (#92)
- eslint: write a projection slice per config root, with core-validated eslintConfigRoots (#86)
- cli: add --help and --version, word argument errors for the person typing, and document every printed line in a tested output contract (#96)
- let file records hold inline disables and TypeScript directives, and judge lint-script options by effect (#97)
- eslint: add CD-2#non-null-assertions for non-null and definite assignment assertions (#109)

### Features

- point each failing clause at its assessment section and its rule's Spirit at the end of a red check (#93)

### Fixes

- reserve not-adopted from mechanism ids and make its refusals say what to do (#85)
- name every missing ESLint peer, the broken ESLint config and its fix, and cap report snippets (#83)
- eslint: treat files under a broken nested ESLint config that a governing config ignores as ignored, as the team's ESLint does (#91)
- say why a check could not measure and what to run next (#94)

### Other changes

- deps: bump zod from 4.4.3 to 4.6.6 in the npm_and_yarn group across 1 directory (#54)
- give every rule a spirit page and move check mechanics to CHECKS.md (#87)
- an assessment of what each high-count clause means, written at adoption (#90)
- state how config files and clause mechanisms change across versions (#108)
- install every install-proof consumer with pnpm (#105)

## 0.1.0-pre.5

### Breaking changes

- raise the ESLint 9 peer floor to 9.28.0, the first with every bulk-suppressions option (#63)
- make the public type entries safe to call stable (#62)
- let a repository list the packages CD-19 confines, confining none by default (#66)
- permit only const assertions, read any from the type, and require tracked references on type directives (#76)

### Features

- let a run leave carve-out forfeiture to another run with assessment.forfeiture and --forfeiture (#64)
- eslint: group the projection's file records by clause set; run hone project and commit the result (#74)
- let a run leave waived clauses unrun with assessment.waivedClauses and --waived-clauses (#73)
- let disciplines.json mark a clause not-adopted, so it is neither run nor projected (#81)

### Other changes

- add the ESLint runner's internal scope set, proven to leave the report unchanged (#68)
- add the team rule set guide and prove it from a packed install (#69)

## 0.1.0-pre.4

### Breaking changes

- raise the Node floor to 22.18, test macOS and Node 24, add a security policy (#42)

### Features

- require team ESLint plugin namespaces to follow their rule set (#40)
- accept the hone/ owner prefix for the tool's own rule set (#39)
- release: add a compatibility policy, a changelog and release tooling (#44)
- publish typed entries @hailstails/hone/rule-set and experimental @hailstails/hone/audit (#60)

### Fixes

- make the pnpm lock reader fail on inline snapshots and dependency sections (#56)
- let hone check finish on large repositories without changing its report (#58)

### Other changes

- Keep versions out of the docs and guard against them coming back (#20)
- declare the authoring types without zod so they can be published (#49)
- move Hone's own repository from bun to pnpm (#50)
- add package and repository hygiene files (#57)

## 0.1.0-pre.3

### Other changes

- Stage npm releases for owner approval instead of publishing them (#19)

## 0.1.0-pre.2

### Breaking changes

- Rename the npm package from `honed` to `@hailstails/hone`; MIGRATING.md section 11 has the steps (#13)

### Other changes

- Prepare the package for npm trusted publishing (#9)
- Run the npm publish job in the npm environment (#12)
- Make `typescript` a required peer (#17)
- Reword the seven CD-19 authorised-location records for this repository (#18)

## 0.1.0-pre.1

### Features

- The first pre-release: one `hone` command with `check` and `project` subcommands, released as a tarball for the npm package `honed` (#4)
- Run Hone's own disciplines on Hone in CI (#3)

### Other changes

- Point the install steps at this repository (#1)
- Carry Hone's CD-19 authorised locations from the earlier record (#2)
- Write the release text from the tool identity, prove the package before release, and give the reserved ESLint namespace its own field (#5)
