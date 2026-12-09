# Entity module

- **Method:** An entity's type and its logic share one module. Its functions take the entity.
- **You can tell because:** No file holds only types, except port declarations.
- **Industry name:** DDD entity (Evans).

Keep business-day arithmetic in the unit that owns the business calendar. A library's `addBusinessDays` would make a decision that belongs to that unit.
