// node scripts/bundle-seed.mjs
//
// Bundles the seed (including the demo data) into one file, seed.mjs, and the
// scheduled upkeep into another, maintenance.mjs. Each runs with plain `node`
// and needs no source files or dev tools. The app image carries both, so a
// one-off task can load the demo data and a scheduled one can do the upkeep in
// a database that can only be reached from inside the network (see
// .github/workflows/seed.yml and infra/operations/maintenance.ts).
import { build } from "esbuild"

await build({
  entryPoints: {
    seed: "prisma/seed.ts",
    maintenance: "scripts/maintenance.ts",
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
