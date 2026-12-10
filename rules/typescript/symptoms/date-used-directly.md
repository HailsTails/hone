# Date used directly

A charge does not call `Date.now()`: its result would then depend on more than its arguments, and dating it is another unit's decision. The instant comes through a port passed in.

> "json and Zod indicate a boundary about external behaviour. Same with clock."
