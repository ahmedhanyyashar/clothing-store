// The dependency rules of docs/standards.md (D1 to D6, S3) as lint rules.
// FEATURE_USES is the dependency table of the standards; the two change together.

/** What each feature may import from other features. `lib/` is always allowed. */
export const FEATURE_USES = {
  auth: [],
  catalog: [],
  address: ["auth"],
  consent: [],
  cart: ["auth", "catalog"],
  orders: ["auth", "catalog", "address", "cart"],
  payments: ["auth", "orders"],
  checkout: [
    "auth",
    "catalog",
    "address",
    "cart",
    "orders",
    "payments",
  ],
  account: ["auth", "address", "orders", "payments"],
  admin: [
    "auth",
    "catalog",
    "address",
    "orders",
    "payments",
  ],
  assistant: [
    "auth",
    "catalog",
    "cart",
    "orders",
    "consent",
  ],
}

const FEATURES = Object.keys(FEATURE_USES)

/** Outside services and the one place that may use each (D6). */
const VENDORS = [
  { name: "nodemailer", where: "src/lib/email" },
  { name: "stripe", where: "src/features/payments" },
  { name: "ai", where: "src/features/assistant" },
  { name: "@ai-sdk/*", where: "src/features/assistant" },
  { name: "@aws-sdk/*", where: "src/lib/storage" },
]

const OPERATIONS = [
  "place",
  "cancel",
  "refund",
  "reconcile",
  "unpaid",
  "webhook",
  "checkout",
  "order-actions",
  "product-changes",
  "roles",
  "audit",
  "uploads",
  "sweep",
  "conversations",
]
const SERVER_ONLY = [
  "@/lib/db/*",
  "@/features/*/queries",
  ...OPERATIONS.map((name) => `@/features/*/${name}`),
]

const restrict = (paths, patterns) => ({
  "@typescript-eslint/no-restricted-imports": [
    "error",
    { paths, patterns },
  ],
})

const featureOf = (feature) => {
  const forbidden = FEATURES.filter(
    (other) =>
      other !== feature &&
      !FEATURE_USES[feature].includes(other)
  )
  return forbidden.map((other) => ({
    group: [
      `@/features/${other}`,
      `@/features/${other}/**`,
    ],
    message: `D2: ${feature} may not use ${other}; see the dependency table in docs/standards.md.`,
  }))
}

const vendorRules = (dir) => {
  const outside = VENDORS.filter(
    (v) => !dir.startsWith(v.where)
  )
  return {
    paths: [
      ...outside
        .filter((v) => !v.name.includes("*"))
        .map((v) => ({
          name: v.name,
          allowTypeImports: true,
          message: `D6: ${v.name} is used only in ${v.where}.`,
        })),
      ...(dir.startsWith("src/lib/db")
        ? []
        : [
            {
              name: "@/generated/prisma/client",
              importNames: ["PrismaClient"],
              message:
                "D6: only lib/db creates a database client.",
            },
          ]),
    ],
    patterns: outside
      .filter((v) => v.name.includes("*"))
      .map((v) => ({
        group: [v.name],
        allowTypeImports: true,
        message: `D6: ${v.name} is used only in ${v.where}.`,
      })),
  }
}

const NO_APP = {
  group: ["@/app", "@/app/**"],
  message: "D4: nothing imports from app/.",
}
const NO_PARENT = {
  group: ["../*", "../**"],
  message:
    "S3: use the @/ alias; relative imports are for a neighbour only.",
}
const NO_SERVER_IN_UI = {
  group: SERVER_ONLY,
  allowTypeImports: true,
  message:
    "D5: UI components receive data as props or call a server action; they never reach the database or a business operation.",
}

const source = ["src/**/*.ts", "src/**/*.tsx"]
const notTests = {
  files: source,
  ignores: [
    "src/**/*.test.ts",
    "src/**/*.test.tsx",
    "src/test/**",
  ],
}

function make(files, ignores, dir, extra = []) {
  const v = vendorRules(dir)
  return {
    files,
    ignores,
    rules: restrict(v.paths, [
      ...v.patterns,
      NO_APP,
      NO_PARENT,
      ...extra,
    ]),
  }
}

const featureGroups = FEATURES.flatMap((feature) => {
  const dir = `src/features/${feature}`
  return [
    make(
      [`${dir}/**/*.ts`, `${dir}/**/*.tsx`],
      notTests.ignores,
      dir,
      featureOf(feature)
    ),
    // UI inside a feature also stays off the server side (D5)
    make(
      [`${dir}/components/**/*.tsx`],
      notTests.ignores,
      dir,
      [...featureOf(feature), NO_SERVER_IN_UI]
    ),
  ]
})

const architecture = [
  // everything in src (D4, D6, S3)
  make(notTests.files, notTests.ignores, "src"),
  // lib knows nothing of features, components or routes (D1)
  ...["", "email", "storage", "db"].map((sub) =>
    make(
      [`src/lib/${sub ? `${sub}/` : ""}**/*.ts`],
      notTests.ignores,
      `src/lib${sub ? `/${sub}` : ""}`,
      [
        {
          group: [
            "@/features",
            "@/features/**",
            "@/components",
            "@/components/**",
          ],
          message:
            "D1: lib/ imports nothing from features/ or components/.",
        },
      ]
    )
  ),
  // primitives import nothing of the project but the class helper (D3)
  make(["src/components/ui/**/*.tsx"], [], "src", [
    {
      group: [
        "@/features",
        "@/features/**",
        "@/lib/*",
        "!@/lib/utils",
      ],
      message:
        "D3: components/ui imports nothing from the project except lib/utils.",
    },
    NO_SERVER_IN_UI,
  ]),
  make(
    ["src/components/layout/**/*.tsx"],
    ["src/**/*.test.tsx"],
    "src",
    [NO_SERVER_IN_UI]
  ),
  ...featureGroups,
]

export default architecture
