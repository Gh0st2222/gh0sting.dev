// Asks GitHub for everything on the site that changes by itself, and writes src/now.json.
// The workflow runs it three times an hour. By hand: GH_TOKEN=$(gh auth token) node src/collect.mjs
//
// Without STATS_TOKEN it only sees public projects. With one that may read your private projects, their lines
// are part of the total. Their names never leave this script.
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { promisify } from 'node:util'

const ME = 'Gh0st2222', TEAM = 'HuhDept/WinRust', WEEKS = 20
// Copies of other people's work don't count as mine.
const COPIES = ['WinRust-Hybrid']
const LANGUAGES = {
  Rust: ['.rs'], Blood: ['.blood'], Svelte: ['.svelte'], JavaScript: ['.js', '.mjs', '.cjs', '.jsx'], TypeScript: ['.ts', '.tsx'],
  Python: ['.py'], CSS: ['.css', '.scss'], HTML: ['.html'], PowerShell: ['.ps1', '.psm1'], Shaders: ['.wgsl', '.hlsl', '.glsl'],
  C: ['.c', '.h'], 'C++': ['.cpp', '.hpp', '.cc'], 'C#': ['.cs'], Go: ['.go'], Java: ['.java'], Kotlin: ['.kt'], Lua: ['.lua'], GDScript: ['.gd'], Shell: ['.sh', '.bat', '.cmd'], Rhai: ['.rhai'],
}
const KIND = new Map(Object.entries(LANGUAGES).flatMap(([name, ends]) => ends.map((x) => [x, name])))
const SKIP = /(^|\/)(node_modules|vendor|third_party|dist|build|target|gen|generated)\/|\.min\./
// The pages of this site are written by a program.
const mine = (path, repo) => !SKIP.test(path) && KIND.has(extname(path).toLowerCase()) && !(repo === 'gh0sting.dev' && path.endsWith('.html'))

const token = process.env.STATS_TOKEN || process.env.GH_TOKEN
if (!token) throw Error('GH_TOKEN is missing')
const run = promisify(execFile)

async function ask(path, body, key = token) {
  for (let i = 1; ; i++) {
    const r = await fetch(`https://api.github.com/${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json', 'user-agent': 'site-numbers' },
    }).catch(() => null)
    const data = r?.ok ? await r.json() : null
    if (data && !data.errors) return data
    if (i === 3) throw Error(`GitHub didn't answer ${path.split('?')[0]}: ${r?.status ?? 'no connection'} ${data?.errors?.[0]?.message ?? ''}`)
    await new Promise((go) => setTimeout(go, 2000 * i))
  }
}
async function pages(path) {
  const all = []
  for (let n = 1; ; n++) {
    const part = await ask(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${n}`)
    all.push(...part)
    if (part.length < 100) return all
  }
}

const lines = {}
const add = (path, n) => { const k = KIND.get(extname(path).toLowerCase()); lines[k] = (lines[k] || 0) + n }

async function count(repo, folder) {
  const at = join(folder, String(repo.id))
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  if (repo.private) Object.assign(env, {
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: 'AUTHORIZATION: basic ' + Buffer.from('x-access-token:' + token).toString('base64'),
  })
  try {
    await run('git', ['clone', '-q', '--depth', '1', repo.clone_url, at], { env, timeout: 120000 })
    const { stdout } = await run('git', ['-C', at, 'ls-files', '-z'], { maxBuffer: 1 << 26 })
    for (const path of stdout.split('\0')) {
      if (!path || !mine(path, repo.name)) continue
      const full = join(at, path)
      if ((await stat(full).catch(() => null))?.size > 1e6) continue
      const text = await readFile(full, 'utf8').catch(() => '')
      add(path, text.split('\n').filter((x) => x.trim()).length)
    }
  } catch { throw Error(repo.private ? 'Could not read a private project' : `Could not read ${repo.name}`) }
}

const all = await pages(process.env.STATS_TOKEN ? 'user/repos?affiliation=owner' : `users/${ME}/repos?type=owner`)
const own = all.filter((r) => !r.fork && !r.archived && r.size && !COPIES.includes(r.name))

async function latest(name) {
  const [repo, list] = await Promise.all([ask(`repos/${name}`), pages(`repos/${name}/releases`)])
  const out = list.filter((r) => !r.draft && !r.prerelease), first = out[0]
  const program = (r) => r?.assets.filter((x) => /\.exe$/i.test(x.name)).sort((a, b) => b.size - a.size)[0]
  const file = program(first)
  return {
    version: first?.tag_name.replace(/^v/, '') ?? '', megabytes: Math.round((file?.size ?? 0) / 1e6), stars: repo.stargazers_count,
    // The program itself, in all versions. The small files next to it are only read to look for updates.
    downloads: list.reduce((n, r) => n + (program(r)?.download_count ?? 0), 0), count: out.length,
    releases: out.map((r) => ({ name: r.tag_name, date: r.published_at, link: r.html_url })),
  }
}

async function pulls(state) {
  const list = []
  for (let after = null; ;) {
    const { data: { search } } = await ask('graphql', { variables: { after, q: `repo:${TEAM} is:pr is:${state} author:${ME}` }, query: `query($q: String!, $after: String) {
      search(type: ISSUE, query: $q, first: 50, after: $after) { pageInfo { hasNextPage endCursor }
        nodes { ... on PullRequest { number title url createdAt mergedAt additions deletions files(first: 100) { nodes { path additions } } } } } }` })
    list.push(...search.nodes)
    if (!search.pageInfo.hasNextPage) return list
    after = search.pageInfo.endCursor
  }
}

const folder = await mkdtemp(join(tmpdir(), 'count-'))
try {
  const [ghost, patrol, winrust, merged, open, year] = await Promise.all([
    latest(`${ME}/ghost-harness`), latest(`${ME}/PullPatrol`), latest(TEAM), pulls('merged'), pulls('open'),
    ask('graphql', { variables: { me: ME }, query: `query($me: String!) { user(login: $me) { contributionsCollection { contributionCalendar {
      totalContributions weeks { contributionDays { date contributionCount } } } } } }` }),
    ...own.map((r) => count(r, folder)),
  ])
  for (const p of merged) for (const f of p.files.nodes) if (mine(f.path, TEAM)) add(f.path, f.additions)
  const calendar = year.data.user.contributionsCollection.contributionCalendar
  const day = (x) => x.slice(0, 10)
  const short = (p, state) => ({ number: p.number, title: p.title, state, date: day(p.mergedAt ?? p.createdAt), plus: p.additions, minus: p.deletions })
  const news = [...ghost.releases.map((r) => ({ ...r, app: 'Ghost' })), ...patrol.releases.map((r) => ({ ...r, app: 'PullPatrol' }))]
    .sort((a, b) => b.date.localeCompare(a.date))
    // Several versions on one day are one piece of news.
    .filter((x, i, l) => l.findIndex((y) => y.app === x.app && day(y.date) === day(x.date)) === i).slice(0, 6)
  const sorted = Object.entries(lines).sort((a, b) => b[1] - a[1])
  const app = ({ releases, ...x }) => x
  const now = {
    at: new Date().toISOString(),
    lines: sorted.reduce((n, x) => n + x[1], 0),
    languages: sorted.map(([name, n]) => ({ name, lines: n })),
    contributions: calendar.totalContributions,
    days: calendar.weeks.slice(-WEEKS).flatMap((w, i) => w.contributionDays.map((d) => ({ date: d.date, week: i, day: new Date(d.date).getUTCDay(), count: d.contributionCount }))),
    ghost: app(ghost), patrol: app(patrol), winrust: app(winrust),
    pulls: [...open.map((p) => short(p, 'open')), ...merged.sort((a, b) => b.mergedAt.localeCompare(a.mergedAt)).map((p) => short(p, 'merged'))],
    news: news.map((x) => ({ at: day(x.date), app: x.app, what: x.name, link: x.link })),
  }
  if (!now.lines || !merged.length || !winrust.version) throw Error('GitHub sent too little')
  await writeFile(new URL('now.json', import.meta.url), JSON.stringify(now, null, 1) + '\n')
  console.log(`${now.lines} lines in ${own.length} projects and ${merged.length} pull requests, ${now.contributions} contributions`)
} finally { await rm(folder, { recursive: true, force: true }) }
