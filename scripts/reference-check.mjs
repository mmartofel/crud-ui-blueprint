// Runs the reference resources' e2e specs against a live API (docs/UPGRADE.md "For blueprint maintainers"): the
// blueprint has no resources of its own, so nothing else runs them. Builds `persons` and `tasks` from
// .claude/skills/crud-resource/references/examples/ in a temporary copy of the working tree, as wiring.md describes,
// then runs typecheck, unit tests and the two specs there. The repository is not changed.
// Needs the Person API stack and .env.local (CONTRACT_SOURCE, OIDC, e2e users), and port 5173 free.
// Arguments go to `playwright test`, e.g. `npm run reference:check -- --project=desktop`.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const KEYS = ['persons', 'tasks']
const LANGUAGES = ['pl', 'en']
const EXAMPLES = '.claude/skills/crud-resource/references/examples'

function fail(message) {
  console.error(`reference:check failed: ${message}`)
  process.exit(1)
}

const source = process.env.CONTRACT_SOURCE
if (!source) fail('set CONTRACT_SOURCE in .env.local (see .env.example)')
if (!readFileSync('ui-manifest.yaml', 'utf8').includes('\nresources: {}')) fail('only for the blueprint: this project has resources')

// Playwright would reuse a server already running on the port, and test another app.
const portInUse = await new Promise((done) => {
  const socket = connect(5173, 'localhost')
  socket.once('connect', () => (socket.destroy(), done(true)))
  socket.once('error', () => done(false))
})
if (portInUse) fail('port 5173 is in use: stop the dev server first')

const copy = realpathSync(mkdtempSync(join(tmpdir(), 'reference-check-')))
// .env.local is not copied: its variables are already in this process's environment.
const env = { ...process.env, CONTRACT_SOURCE: /^https?:/.test(source) ? source : resolve(source) }

function run(command, ...args) {
  console.log(`\n> ${command} ${args.join(' ')}`)
  if (spawnSync(command, args, { cwd: copy, env, stdio: 'inherit' }).status !== 0) {
    fail(`${command} ${args.join(' ')}\nThe copy is kept for a closer look (delete it afterwards): ${copy}`)
  }
}

/** Replaces one anchor in a file of the copy; a missing anchor means the blueprint's wiring points moved. */
function edit(file, anchor, replacement) {
  const path = join(copy, file)
  const text = readFileSync(path, 'utf8')
  if (text.split(anchor).length !== 2) fail(`${file}: expected exactly one "${anchor}"`)
  writeFileSync(path, text.replace(anchor, () => replacement))
}

const files = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).stdout
for (const file of files.split('\0')) if (file && existsSync(file)) cpSync(file, join(copy, file))

// The files of each example, as listed in its README.md.
for (const key of KEYS) {
  cpSync(`${EXAMPLES}/${key}/feature`, join(copy, 'src/features', key), { recursive: true })
  cpSync(`${EXAMPLES}/${key}/${key}.spec.ts`, join(copy, `e2e/${key}.spec.ts`))
  for (const lang of LANGUAGES) cpSync(`${EXAMPLES}/${key}/locales/${lang}/${key}.json`, join(copy, `src/locales/${lang}/${key}.json`))
}
for (const lang of LANGUAGES) {
  const enums = KEYS.map((key) => JSON.parse(readFileSync(`${EXAMPLES}/${key}/locales/${lang}/enums.json`, 'utf8')))
  writeFileSync(join(copy, `src/locales/${lang}/enums.json`), JSON.stringify(Object.assign({}, ...enums), null, 2))
}

// The registration lines (wiring.md "Registration").
const entries = KEYS.map((key) => readFileSync(`${EXAMPLES}/${key}/manifest.yaml`, 'utf8'))
edit('ui-manifest.yaml', '\nresources: {}', `\nresources:\n${entries.join('\n')}`)
edit('src/manifest/index.ts', 'export type ResourceKey = never', `export type ResourceKey = ${KEYS.map((key) => `'${key}'`).join(' | ')}`)
edit('src/router.tsx', "import { createBrowserRouter } from 'react-router'", `import { createBrowserRouter } from 'react-router'
${KEYS.map((key) => `import { ${key}Routes } from '@/features/${key}/routes'`).join('\n')}`)
edit('src/router.tsx', "{ path: '*'", `${KEYS.map((key) => `...${key}Routes,`).join(' ')}\n      { path: '*'`)
edit('src/api/sources.ts', "import type { RecordId } from '@/lib/ids'", `import type { RecordId } from '@/lib/ids'
import { getGetPersonQueryKey, getListPersonsQueryKey, getPerson, listPersons } from '@/api/generated/endpoints/persons/persons'
import { getGetTaskQueryKey, getListTasksQueryKey, getTask, listTasks } from '@/api/generated/endpoints/tasks/tasks'`)
edit('src/api/sources.ts', 'ResourceSource> = {}', `ResourceSource> = {
  persons: { list: listPersons, get: getPerson, listKey: getListPersonsQueryKey, getKey: getGetPersonQueryKey },
  tasks: { list: listTasks, get: getTask, listKey: getListTasksQueryKey, getKey: getGetTaskQueryKey },
}`)
for (const lang of LANGUAGES) {
  const imports = KEYS.map((key) => `import ${lang}${key} from '@/locales/${lang}/${key}.json'`).join('\n')
  edit('src/i18n/resources.ts', `import ${lang}Common from`, `${imports}\nimport ${lang}Common from`)
  // crud-ui-init adds these labels in a project.
  edit(`src/locales/${lang}/common.json`, '"roles": {}', '"roles": { "person-viewer": "Viewer", "person-editor": "Editor" }')
  edit('src/i18n/resources.ts', `enums: ${lang}Enums`, `enums: ${lang}Enums, ${KEYS.map((key) => `${key}: ${lang}${key}`).join(', ')}`)
}

run('npm', 'ci', '--prefer-offline', '--no-audit', '--no-fund', '--loglevel=error')
run('npm', 'run', 'contract:pull')
run('npm', 'run', 'api:generate')
run('npm', 'run', 'typecheck')
run('npm', 'test')
const extra = process.argv.slice(2)
const projects = extra.some((arg) => arg.startsWith('--project')) ? [] : ['--project=desktop', '--project=mobile']
run('npx', 'playwright', 'test', ...KEYS.map((key) => `e2e/${key}.spec.ts`), ...projects, '--reporter=list', ...extra)

rmSync(copy, { recursive: true, force: true })
console.log('\nreference:check passed')
