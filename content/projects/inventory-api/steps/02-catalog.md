## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Which status code each outcome gets: 201 with Location, 400, 404, 409 ([Create & Read Handlers](/lesson/project-task-api/handlers/create-read))
- Why input is validated once at the boundary and every field error comes back in one 400 ([Validating Input](/lesson/project-task-api/domain-model/validation))
- Why a UNIQUE constraint, not a "does it exist?" query first, decides a 409 for a duplicate ([Races, unique constraints and atomic updates](/lesson/system-design-crud/concurrency/races-atomic))

## Goal

Endpoints to create and read products and locations. You built this shape in the task-api project;
here it is quick, and it gives the later steps something to move stock between.

## What to build

### Products

`POST /products` with `{ sku, name, reorderPoint? }`:

- Trim the SKU and upper-case it (`' wid-001 '` becomes `'WID-001'`); trim the name.
  `reorderPoint` is optional (default 0) and must be a whole number of 0 or more.
- Invalid input is a `400 validation_failed` whose `details` name every bad field
  (`sku`, `name`, `reorderPoint`).
- A SKU that exists already (in any case) is `409 sku_taken`.
- Success is `201` with `{ id, sku, name, reorderPoint, createdAt }`, `createdAt` from `now()`.

`GET /products/:sku` finds a product whatever the case of the SKU, or answers `404 not_found`.

### Locations

`POST /locations` with `{ code, name }`: the code is upper-cased like a SKU (2 to 16 characters);
`409 code_taken` for a duplicate; `201` with `{ id, code, name, createdAt }`.
`GET /locations` answers `{ items: [...] }` ordered by code.

The API speaks camelCase (`reorderPoint`, `createdAt`); the columns stay snake_case. Map rows to
response objects in one function per table.

## Acceptance criteria

- [ ] `POST /products` creates a product with the normalized SKU and name, and answers 201 with it
- [ ] `GET /products/:sku` is case-insensitive and answers 404 for an unknown SKU
- [ ] Invalid products are a 400 naming every bad field; broken JSON is `invalid_json`
- [ ] A duplicate SKU, in any case, is `409 sku_taken`
- [ ] `POST /locations` and `GET /locations` work, with `409 code_taken` for a duplicate code

## If you are stuck

- `INSERT ... RETURNING *` gives you the stored row in the same statement.
- An Express `Router()` per area (`src/catalog.js`) keeps `app.js` short:
  `app.use(catalogRouter({ db, now }))`.
- Lessons: [CRUD handlers](/lesson/express-api/handlers/crud-handlers),
  [Error envelopes](/lesson/api-design/error-contracts/error-envelopes),
  [Schema validation](/lesson/api-design/validation-contracts/schema-validation).
