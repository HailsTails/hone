# Computed value in a test

Use `structuredClone`, deterministic `Math` operations, `Map` and `URL` directly in business logic. Write out a test's expected value without computing it with those built-ins.

Helen's ruling on computing the expected value was "Math and map are deterministic logic. Banned in tests."
