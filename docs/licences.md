# Licences

The project's own code is under the MIT licence ([LICENSE](../LICENSE)). This page records the licences of the production dependencies, as `pnpm licenses list --prod` reports them on 2026-12-10 (242 packages, direct and transitive).

| Licence                          | Packages | Notes                                                                                         |
| -------------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| MIT                              | 176      |                                                                                               |
| Apache-2.0                       | 46       |                                                                                               |
| ISC                              | 11       | Includes `lucide-react`, the icon set                                                         |
| BSD-3-Clause                     | 2        | `fast-uri`, `source-map-js`                                                                   |
| MPL-2.0                          | 2        | `lightningcss` (build step only, used unmodified)                                             |
| BSD-2-Clause                     | 1        | `dotenv`                                                                                      |
| MIT-0                            | 1        | `nodemailer`                                                                                  |
| 0BSD                             | 1        | `tslib`                                                                                       |
| AFL-2.1 OR BSD-3-Clause          | 1        | `json-schema` (taken under BSD-3-Clause)                                                      |
| CC-BY-4.0                        | 1        | `caniuse-lite`, browser-support data; attribution is kept in the package                      |
| Apache-2.0 AND LGPL-3.0-or-later | 1        | `sharp`'s prebuilt image library for the platform. It is linked dynamically and not modified. |

No dependency is under a licence that bars use in a commercial or public project. The LGPL and MPL parts are used unmodified; a change to one of them would have to be published under its own licence.

Check the list again when dependencies change in a major update: `pnpm licenses list --prod`.
