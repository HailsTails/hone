# Assessment

What this repository's checks are telling us, and where the code is going. Each check's section sharpens what the symptoms page says for this codebase; it does not repeat the rule. Read a check's section before changing code to make it pass.

## Rules adopted

- `<rule>`: <why it matters in this codebase, in one line>

## Checks not selected

The rule the check serves does not apply to this codebase.

- `<symptom>#<check>`: <why it does not apply>

## Rules adopted, check not run

The rule binds, but its check is not a true measure of the intent here, or cannot work here. Review carries the intent.

- `<symptom>#<check>`: <why the check does not fit here>; <how review covers the intent>

## Judgement rules adopted

Applied in review with the lens each rule item names.

- `<rule>`: <lens>

## <symptom>#<check>

- **Cause here:** <a case or breach site from the symptom's "May indicate" or "Breach usually sits", named as the symptoms page names it>. <How it shows in this codebase.>
- **Sites:** <count> at <commit>, in <folders or files>. For example <file:line>, <file:line>.
- **Forward goal:** <the cleaner design, in this codebase's terms>.
- **Steps:** 1. <the step that unlocks the rest> 2. <the next step>
- **Debt:** held by <owner>; recorded in `hone-records/debt/<symptom>.json`, or none.

Repeat **Cause here** and **Sites** for each cause the sites show. Write one section per check whose findings are not all fixed in the change that adopts it, with the check alone as its heading.
