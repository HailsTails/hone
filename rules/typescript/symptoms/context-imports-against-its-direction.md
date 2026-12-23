# Context imports against its direction

A context reaches only the contexts upstream of it that it names. An import the other way usually means the code belongs to the context that imports it, or the upstream context is missing a term both need.

Test files are judged too: a test that imports a context its own context does not reach couples the two contexts as production code does.
