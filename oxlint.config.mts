import cloudflare from '@cloudflare/oxlint-config'
import { defineConfig } from 'oxlint'

const testFiles = ['**/tests/**', '**/*.test.{ts,tsx}']

const declarations = ['const', 'let', 'var']
const singleLineDeclarations = ['singleline-const', 'singleline-let', 'singleline-var']
const multiLineStatements = ['multiline-const', 'multiline-let', 'multiline-var', 'multiline-expression']

export default defineConfig({
  extends: [cloudflare],
  jsPlugins: [{ name: '@stylistic', specifier: '@stylistic/eslint-plugin' }],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    '**/dist/**',
    '**/target/**',
    '**/.next/**',
    '**/out/**',
    '**/.tanstack/**',
    'research/**',
    'packages/game-data/src/generated/**',
    'packages/contracts/openapi/**',
    'packages/api-client/src/generated/**',
    'apps/web/next-env.d.ts',
    'apps/site/src/routeTree.gen.ts',
    'apps/desktop/app/gen/**',
  ],
  options: {
    // typecheck runs on its own in CI with bun check
    typeCheck: false,
  },
  rules: {
    // functions read in paragraphs: a blank line after guard clauses and blocks, around multi-line
    // steps, after declarations and before return
    '@stylistic/padding-line-between-statements': [
      'error',
      { blankLine: 'always', prev: '*', next: 'return' },
      { blankLine: 'always', prev: ['if', 'block-like'], next: '*' },
      { blankLine: 'always', prev: declarations, next: '*' },
      { blankLine: 'any', prev: singleLineDeclarations, next: singleLineDeclarations },
      { blankLine: 'always', prev: '*', next: multiLineStatements },
      { blankLine: 'always', prev: multiLineStatements, next: '*' },
    ],
    // T[] for simple types, Array<...> for unions and object types, as the repo already writes
    'typescript/array-type': ['error', { default: 'array-simple' }],
    // checks grouping only where a number has separators: 1_000 stays, ids, years, ports and codes stay bare
    'unicorn/numeric-separators-style': [
      'error',
      {
        onlyIfContainsSeparator: true,
        number: { minimumDigits: 0, groupLength: 3 },
        hexadecimal: { minimumDigits: 0, groupLength: 4 },
      },
    ],
    // comments start lowercase; acronyms, identifiers and product names may lead
    'capitalized-comments': [
      'error',
      'never',
      {
        ignorePattern: String.raw`[A-Z][A-Z0-9_]+\b|[A-Z][a-z0-9]+[A-Z]|[A-Z]\w*[.(\[<']|(?:Alertmanager|Brawlhalla|Brawltools|Bun|Chrome|Cloudflare|Discord|Docker|Dokploy|Elo|Firefox|Grafana|Next|Postgres|Safari|Steam|Tauri|Traefik|Zod)\b`,
        ignoreConsecutiveComments: true,
      },
    ],
    // [...text].length counts code points, the same count as postgres char_length
    'typescript/no-misused-spread': ['error', { allow: ['string'] }],

    // biome's recommended rules that the cloudflare set leaves off
    'default-case-last': 'error',
    'jsx-a11y/anchor-ambiguous-text': 'error',
    'jsx-a11y/anchor-has-content': 'error',
    'jsx-a11y/anchor-is-valid': 'error',
    'jsx-a11y/aria-activedescendant-has-tabindex': 'error',
    'jsx-a11y/aria-props': 'error',
    'jsx-a11y/aria-proptypes': 'error',
    'jsx-a11y/aria-role': 'error',
    'jsx-a11y/aria-unsupported-elements': 'error',
    'jsx-a11y/autocomplete-valid': 'error',
    'jsx-a11y/click-events-have-key-events': 'error',
    'jsx-a11y/heading-has-content': 'error',
    'jsx-a11y/html-has-lang': 'error',
    'jsx-a11y/iframe-has-title': 'error',
    'jsx-a11y/img-redundant-alt': 'error',
    'jsx-a11y/interactive-supports-focus': 'error',
    'jsx-a11y/label-has-associated-control': 'error',
    'jsx-a11y/lang': 'error',
    'jsx-a11y/media-has-caption': 'error',
    'jsx-a11y/mouse-events-have-key-events': 'error',
    'jsx-a11y/no-access-key': 'error',
    'jsx-a11y/no-aria-hidden-on-focusable': 'error',
    'jsx-a11y/no-autofocus': 'error',
    'jsx-a11y/no-distracting-elements': 'error',
    'jsx-a11y/no-interactive-element-to-noninteractive-role': 'error',
    'jsx-a11y/no-noninteractive-element-to-interactive-role': 'error',
    'jsx-a11y/no-noninteractive-tabindex': 'error',
    'jsx-a11y/no-redundant-roles': 'error',
    'jsx-a11y/no-static-element-interactions': 'error',
    'jsx-a11y/role-has-required-aria-props': 'error',
    'jsx-a11y/role-supports-aria-props': 'error',
    'jsx-a11y/scope': 'error',
    'jsx-a11y/tabindex-no-positive': 'error',
    'no-constructor-return': 'error',
    'no-extra-label': 'error',
    'no-inner-declarations': 'error',
    'no-label-var': 'error',
    'no-lone-blocks': 'error',
    'no-multi-assign': 'error',
    'no-proto': 'error',
    'no-return-assign': 'error',
    'no-script-url': 'error',
    'no-sequences': 'error',
    'no-template-curly-in-string': 'error',
    'no-unneeded-ternary': 'error',
    'no-useless-computed-key': 'error',
    'no-useless-constructor': 'error',
    'oxc/no-const-enum': 'error',
    'prefer-exponentiation-operator': 'error',
    'prefer-numeric-literals': 'error',
    'prefer-regex-literals': 'error',
    'prefer-template': 'error',
    radix: 'error',
    'react/jsx-no-useless-fragment': 'error',
    'react/no-array-index-key': 'error',
    'typescript/adjacent-overload-signatures': 'error',
    'typescript/consistent-type-exports': 'error',
    'typescript/dot-notation': 'error',
    'typescript/no-this-alias': 'error',
    'typescript/no-useless-empty-export': 'error',
    'typescript/prefer-function-type': 'error',
    'typescript/prefer-literal-enum-member': 'error',
    'typescript/prefer-optional-chain': 'error',
    'unicorn/new-for-builtins': 'error',
    'unicorn/no-static-only-class': 'error',
    'unicorn/no-thenable': 'error',
    'unicorn/no-useless-switch-case': 'error',
    'unicorn/prefer-date-now': 'error',
    'unicorn/prefer-dom-node-text-content': 'error',
    'unicorn/prefer-math-min-max': 'error',

    // flags role img, status, slider and listbox on composite widgets where no native tag fits
    'jsx-a11y/prefer-tag-over-role': 'off',
    // cookieStore only reached every browser in 2025
    'unicorn/no-document-cookie': 'off',
    // oxlint 1.98 flags Promise.withResolvers<void>(), a valid generic argument
    'typescript/no-invalid-void-type': 'off',
    // only ever flags apostrophes in copy; tsc already rejects a stray > or } in jsx text
    'react/no-unescaped-entities': 'off',
    // instanceof is how dom nodes, dates, form data and error classes are narrowed
    '@nkzw/no-instanceof': 'off',
    // iterator helpers read worse than filter().map() and nothing here is measured as slow
    'quality/no-array-filter-map': 'off',
    // spreading null instead of {} saves an allocation and reads like a trick
    'quality/no-conditional-empty-object-spread': 'off',
    // an unparsed payload is honestly unknown; the module that owns its meaning parses it
    'quality/no-unknown-returns': 'off',
    // Record<string, unknown> is the narrowing step between unknown and a parsed type
    'quality/no-unsafe-dictionary-type': 'off',
    // JSON.parse(JSON.stringify(value)) here means the json form of a value, which structuredClone does not give
    'unicorn/prefer-structured-clone': 'off',
  },
  overrides: [
    {
      files: ['**/*.{ts,tsx,mts,cts}'],
      rules: {
        // tsc only reports unreachable code when allowUnreachableCode is false, which the tsconfig leaves unset
        'no-unreachable': 'error',
      },
    },
    {
      // cloudflare relaxes these for *.test.ts only; fakes and fixtures in tests/ need the same
      files: testFiles,
      rules: {
        'typescript/no-explicit-any': 'off',
        'typescript/no-non-null-assertion': 'off',
        'typescript/no-unsafe-argument': 'off',
        'typescript/no-unsafe-assignment': 'off',
        'typescript/no-unsafe-member-access': 'off',
        'typescript/only-throw-error': 'off',
        'typescript/unbound-method': 'off',
        // rows and json read in tests are any; a wrong field fails the test itself
        'typescript/no-unsafe-call': 'off',
        'typescript/no-unsafe-return': 'off',
        // a fake fills in only the part of a port the test uses
        'typescript/no-unsafe-type-assertion': 'off',
        'quality/no-chained-type-assertions': 'off',
        // bun's expect().rejects settles before it returns, but the await keeps the form readers know from jest
        'typescript/await-thenable': 'off',
        // a helper sits inside the describe block that uses it
        'unicorn/consistent-function-scoping': 'off',
        // tests swap console out to capture it, and fake child processes print
        'no-console': 'off',
        // tests hold source text and shell snippets as strings
        'no-template-curly-in-string': 'off',
        // tests feed hostile urls to the sanitisers
        'no-script-url': 'off',
        // table and surface tests walk every export of a module
        'import/no-namespace': 'off',
      },
    },
    {
      // tanstack router signals not-found and redirects by throwing what notFound() and redirect() return
      files: ['apps/site/src/routes/**'],
      rules: { 'typescript/only-throw-error': 'off' },
    },
    {
      // browser code reports failures to the devtools console; there is no server log to send them to
      files: [
        'apps/site/src/components/**',
        'apps/web/src/app/**/error.tsx',
        'apps/web/src/components/**',
        'apps/desktop/ui/**',
      ],
      rules: { 'no-console': ['error', { allow: ['error', 'warn'] }] },
    },
    {
      // the replay worker runs alone on its vm and logs to journald through stdout and stderr
      files: ['apps/replay-worker/src/**'],
      rules: { 'no-console': 'off' },
    },
    {
      // command-line tools and entry points print to the terminal
      files: [
        '**/scripts/**',
        '**/cli.ts',
        'infra/app/*.ts',
        'infra/observability/*.ts',
        'infra/observability/alert-relay/main.ts',
        'apps/discord-bot/src/deploy-commands.ts',
        'apps/discord-bot/src/smoke.ts',
        'apps/replay-worker/src/index.ts',
        'apps/desktop/ui/preview/**',
      ],
      rules: { 'no-console': 'off' },
    },
    {
      // errors thrown here reach the browser through seroval, which would send the cause with its internal details
      files: ['apps/site/src/server/**'],
      rules: { 'preserve-caught-error': 'off' },
    },
    {
      // fixed slots and repeated hits with no identity but their position
      files: [
        'apps/site/src/components/match/review/ReviewFacts.tsx',
        'apps/site/src/components/player/ActivityBars.tsx',
        'apps/web/src/components/Leaderboard/LeaderboardSkeleton.tsx',
      ],
      rules: { 'react/no-array-index-key': 'off' },
    },
    {
      // format 3 files are taken as they come; a full parser could refuse files the player loads today
      files: ['packages/replay-player/src/read.ts'],
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
    {
      // claim has already run the row through its job's parsePayload, which ties the kind to its payload
      files: ['packages/modules/queue/db/operation-row.ts'],
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
    {
      // the published client takes the API's answers as the generated types say, without a validator to ship
      files: ['packages/api-client/src/read-json.ts'],
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
    {
      // maps the runtime module list onto the type-level procedure map, which typescript can't express
      files: ['apps/api/src/orpc/router.ts'],
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
    {
      // Object.create returns any, and the client view must inherit from the shared client
      files: ['packages/foundation/database.ts'],
      rules: { 'typescript/no-unsafe-return': 'off' },
    },
    {
      // forgetLostSheets is called through a WeakRef<this>, which the rule doesn't follow
      files: ['packages/replay-player/src/load.ts'],
      rules: { 'no-unused-private-class-members': 'off' },
    },
    // a .cjs file can only require
    { files: ['**/*.cjs'], rules: { 'typescript/no-require-imports': 'off' } },
    // radix primitives are documented as namespace imports
    { files: ['apps/web/src/components/ui/**'], rules: { 'import/no-namespace': 'off' } },
    // html wants charset utf-8 with the dash
    { files: ['apps/site/src/routes/__root.tsx'], rules: { 'unicorn/text-encoding-identifier-case': 'off' } },
  ],
})
