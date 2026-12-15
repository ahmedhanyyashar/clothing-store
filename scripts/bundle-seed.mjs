// node scripts/bundle-seed.mjs
//
// Bundles the seed (including the demo data) into one file, seed.mjs, the
// scheduled upkeep into maintenance.mjs and the Stripe key check into
// payments-check.mjs. Each runs with plain `node` and needs no source files or
// dev tools. The app image carries all three, so a one-off task can load the
// demo data or check the payment key, and a scheduled one can do the upkeep in
// a database that can only be reached from inside the network (see
// .github/workflows/seed.yml and infra/operations/maintenance.ts).
import { build } from "esbuild"

await build({
  entryPoints: {
    seed: "prisma/seed.ts",
    maintenance: "scripts/maintenance.ts",
    "payments-check": "scripts/payments-check.ts",
  },
  outdir: ".",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  // the generated database client uses import.meta, which only modules have
  format: "esm",
  target: "node24",
  external: ["pg-native"],
  // some bundled libraries still call require()
  banner: {
    js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);',
  },
})
