# Map out at the adapter

- **Method:** Business logic hands the adapter our own value. Only the adapter turns it into the receiver's form (`JSON.stringify`, a status, a header).
- **You can tell because:** No outside form is built in business logic.
- **Industry name:** anticorruption layer (Evans).
