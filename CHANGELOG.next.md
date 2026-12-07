### ⚠️ Changed output shape

`@gedatou/cadenza-ui` now ships **one module per component** instead of a single `dist/index.mjs`. The public API, the `exports` map and the types are unchanged — nothing to edit in consuming code — but what a bundler sees is different:

- A consumer with route-level code splitting no longer gets the whole library in the static closure of its entry chunk; each route chunk only carries the components it uses. Measured on a TanStack Start + Vite 8 app: the entry closure went from 1419.6 kB to 1139.5 kB, and the 735 kB all-components chunk is gone. CSS is byte-for-byte the same.
- `'use client'` now sits on each component module rather than on the entry. `index.mjs` deliberately carries no directive, so a Next.js server component that imports one component no longer pulls the whole library into the client bundle.
- Always import from the package entry (`@gedatou/cadenza-ui`); deep imports into `dist/` are not part of the API.
