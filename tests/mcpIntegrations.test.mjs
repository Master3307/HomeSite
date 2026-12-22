// Connected /dash integrations (Food Tracker, MasterVault): OAuth, tokens, tools, notes — against a made-up service.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const mcp = require('../server/services/mcpClient.cjs')
const { foodtracker, mastervault } = require('../server/services/dashMcpAdapters.cjs')

const CALLBACK = 'https://api.example.test/dash/integrations/connected'

/* A service with OAuth and /mcp; `tools` answer like the real ones. */
function service({ tools = {}, accepts = () => true } = {}) {
  const state = { refresh: null, access: null, redirect: null, challenge: null, refreshes: 0, calls: [] }
  const answer = (status, data) => ({ status, buffer: Buffer.from(JSON.stringify(data)) })
  const tokens = () => {
    state.access = `access-${Math.random()}`
    state.refresh = `refresh-${Math.random()}`
    return answer(200, { access_token: state.access, refresh_token: state.refresh, expires_in: 3600 })
  }
  const request = async (path, { json, form, headers = {} } = {}) => {
    if (path === '/.well-known/oauth-authorization-server')
      return answer(200, { authorization_endpoint: 'https://food.example.test/oauth/authorize', token_endpoint: 'https://food.example.test/oauth/token', registration_endpoint: 'https://food.example.test/oauth/register' })
    if (path === '/oauth/register') {
      if (!accepts(json.redirect_uris[0])) return answer(400, { error: 'invalid_redirect_uri' })
      state.redirect = json.redirect_uris[0]
      return answer(201, { client_id: 'client-1' })
    }
    if (path === '/oauth/token') {
      if (form.grant_type === 'authorization_code') {
        const fits = createHash('sha256').update(form.code_verifier).digest('base64url') === state.challenge
        return form.code === 'good' && fits && form.redirect_uri === state.redirect ? tokens() : answer(400, { error: 'invalid_grant' })
      }
      state.refreshes += 1
      return form.refresh_token === state.refresh ? tokens() : answer(400, { error: 'invalid_grant' })
    }
    if (path === '/mcp') {
      if (headers.Authorization !== `Bearer ${state.access}`) return answer(401, {})
      const { name, arguments: args } = json.params
      state.calls.push([name, args])
      if (!tools[name]) return answer(200, { result: { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] } })
      try {
        const result = tools[name](args)
        return answer(200, { result: typeof result === 'string' ? { content: [{ type: 'text', text: result }] } : { structuredContent: result, content: [] } })
      } catch (error) {
        return answer(200, { result: { isError: true, content: [{ type: 'text', text: error.message }] } })
      }
    }
    return answer(404, {})
  }
  return { state, request }
}

let ids = 0
async function connected(options, config = {}) {
  const fake = service(options)
  let secrets = {}
  const ctx = { id: `int-${ids++}`, url: 'https://food.example.test', config, request: fake.request, freshSecrets: () => secrets, saveSecrets: (next) => (secrets = next) }
  const started = await mcp.begin(ctx, CALLBACK)
  fake.state.challenge = new URL(started.address).searchParams.get('code_challenge')
  secrets = await mcp.exchange(ctx, started.pending, 'good')
  return { ctx, fake, started, secrets: () => secrets }
}

test('connecting: PKCE, the code is swapped for tokens, only the refresh token is kept', async () => {
  const { started, secrets } = await connected()
  const address = new URL(started.address)
  assert.equal(address.origin, 'https://food.example.test')
  assert.equal(address.searchParams.get('redirect_uri'), CALLBACK)
  assert.equal(address.searchParams.get('state'), started.state)
  assert.equal(started.manual, false)
  assert.deepEqual(Object.keys(secrets()).sort(), ['clientId', 'refreshToken', 'tokenPath'])
  assert.ok(!JSON.stringify(secrets()).includes('access-'))
})

test('a service that only takes local apps: the address is copied back by hand', async () => {
  const { started } = await connected({ accepts: (uri) => uri.startsWith('http://localhost:') })
  assert.equal(started.manual, true)
})

test('a wrong code is refused', async () => {
  const fake = service()
  const ctx = { id: 'int-wrong', url: 'https://food.example.test', request: fake.request }
  const started = await mcp.begin(ctx, CALLBACK)
  await assert.rejects(mcp.exchange(ctx, started.pending, 'bad'), { status: 400 })
})

test('many calls at once refresh only once, and the new refresh token is saved', async () => {
  const { ctx, fake, secrets } = await connected({ tools: { get_day: () => ({ totals: { kcal: 812.4 } }) } })
  mcp.forgetAccess(ctx.id)
  const before = secrets().refreshToken
  await Promise.all([1, 2, 3].map(() => mcp.callTool(ctx, 'get_day')))
  assert.equal(fake.state.refreshes, 1)
  assert.notEqual(secrets().refreshToken, before)
  assert.equal(await foodtracker.test(ctx), '812 kcal')
})

test('disconnected there: a clear error', async () => {
  const { ctx, fake } = await connected()
  mcp.forgetAccess(ctx.id)
  fake.state.refresh = 'gone'
  await assert.rejects(mcp.callTool(ctx, 'get_day'), { status: 409 })
})

test('food: values are checked, recent foods work without the my_foods tool', async () => {
  const entry = (id, grams) => ({ id: `e${id}`, food: { id, names: { en: `Food ${id}` } }, grams, kcal: grams * 2 })
  const { ctx, fake } = await connected({ tools: { get_day: ({ date }) => ({ day: date ?? '2026-12-22', entries: date ? [entry(1, 50)] : [entry(1, 100), entry(2, 30)] }), log_food: (args) => ({ logged: args }) } })
  const recent = await foodtracker.actions.foods(ctx, { list: 'latest' })
  assert.equal(recent.lists, false)
  assert.deepEqual(recent.foods.map((food) => [food.id, food.lastGrams, food.per100g.kcal]), [[2, 30, 200], [1, 100, 200]])
  assert.deepEqual(fake.state.calls.filter(([name]) => name === 'get_day').map(([, args]) => args.date), [undefined, '2026-12-21', '2026-12-20'])
  assert.throws(() => foodtracker.mutations.log(ctx, { foodId: 1, meal: 'brunch', grams: 10 }), { status: 400 })
  assert.throws(() => foodtracker.mutations.log(ctx, { foodId: 1, meal: 'lunch', grams: -5 }), { status: 400 })
  assert.deepEqual((await foodtracker.mutations.log(ctx, { foodId: 1, meal: 'lunch', grams: 80 })).logged, { foodId: 1, meal: 'lunch', grams: 80 })
})

/* A tiny vault, answering like the app's mcp.rs (numbered lines in parts of `part` lines). */
function vault(notes, part = 3) {
  const version = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12)
  const need = (path) => {
    if (!(path in notes)) throw new Error('No such file.')
    return notes[path]
  }
  return {
    read_note: ({ path, offset = 1, limit }) => {
      const lines = need(path).split('\n')
      const shown = lines.slice(offset - 1, offset - 1 + Math.min(limit, part))
      const last = offset - 1 + shown.length
      return `${path}: lines ${offset}-${last} of ${lines.length}, version ${version(notes[path])}.${last < lines.length ? ` Read on with offset=${last + 1}.` : ''}\n${shown.map((line, i) => `${String(offset + i).padStart(6)}\t${line}\n`).join('')}`
    },
    edit_lines: ({ path, start_line, end_line, new_text, version: seen }) => {
      if (seen !== version(need(path))) throw new Error('The note changed since you read it (version a, now b). Read it again.')
      const lines = notes[path].split('\n')
      lines.splice(start_line - 1, end_line - start_line + 1, ...(new_text === '' ? [] : new_text.replace(/\n$/, '').split('\n')))
      notes[path] = lines.join('\n')
      return `Edited ${path} (lines ${start_line}-${end_line}). New version ${version(notes[path])}.\n-old\n+new`
    },
    daily_note: ({ date }) => `Daily/${date}.md\n\n${(notes[`Daily/${date}.md`] ??= '# Day\n')}`,
    append_to_note: ({ path, text }) => ((notes[path] += text), `Appended to ${path}.`),
    set_task: ({ path, line }) => `Ticked line ${line} of ${path}.`,
    find_files: () => 'Made/Up.md\nMade/Up.png',
    search: () => 'Made/Up.md\n  some words\nMade/Other.md',
    list_tasks: () => 'Made/Up.md:4: [ ] Water the plants\n… stopped early; pass a folder to narrow it down.',
    write_file: ({ path }) => `Saved ${path}.`,
    download_file: ({ offset }) => `size=8 offset=${offset} next_offset=done\n${Buffer.from('\x89PNG\r\n\x1a\n', 'latin1').toString('base64')}`,
  }
}

test('notes: read in parts, saved exactly as typed, never over a newer version', async () => {
  const notes = { 'Made/Up.md': '# Up\n\n12\tnot a number\n- [ ] Water the plants\n\n' }
  const { ctx } = await connected({ tools: vault(notes) })
  const note = await mastervault.actions.note(ctx, { path: 'Made/Up' })
  assert.equal(note.content, notes['Made/Up.md'])
  for (const content of ['one line', 'ends\n', 'ends twice\n\n', '', '\n', 'a\nb\nc\nd\ne\nf\n']) {
    const now = await mastervault.actions.note(ctx, { path: 'Made/Up.md' })
    const saved = await mastervault.mutations.save(ctx, { path: 'Made/Up.md', content, version: now.version, lines: now.lines })
    assert.equal(notes['Made/Up.md'], content)
    assert.equal(saved.lines, content.split('\n').length)
  }
  await assert.rejects(mastervault.mutations.save(ctx, { path: 'Made/Up.md', content: 'mine', version: note.version, lines: note.lines }), { status: 409 })
})

test('notes: looking at a day never makes a file; writing does', async () => {
  const notes = {}
  const { ctx } = await connected({ tools: vault(notes) }, { dailyFolder: 'Daily' })
  assert.deepEqual(await mastervault.actions.daily(ctx, { date: '2026-12-22' }), { path: 'Daily/22.12.2026.md', exists: false, content: '', version: null, lines: 0 })
  assert.deepEqual(notes, {})
  const made = await mastervault.mutations.createDaily(ctx, { date: '2026-12-22' })
  assert.equal(made.path, 'Daily/22.12.2026.md')
  await mastervault.mutations.append(ctx, { date: '2026-12-22', text: 'a thought' })
  assert.equal(notes['Daily/22.12.2026.md'], '# Day\na thought')
})

test('notes: a new task goes under "New:" or at the end, with the vault\'s fields', async () => {
  const notes = { 'Made/Up.md': 'New:\n- [ ] old\n\nOther', 'Made/End.md': 'x' }
  const { ctx } = await connected({ tools: vault(notes) }, { tasksFile: 'Made/Up' })
  await mastervault.mutations.addTask(ctx, { text: 'Essay\n- [ ] sneaky', due: '2026-12-25', time: '18:00', prio: 'high', subject: 'Eng]lish' })
  assert.equal(notes['Made/Up.md'], 'New:\n- [ ] Essay - [ ] sneaky [due:: 2026-12-25T18:00] [prio:: high] [subject:: English]\n- [ ] old\n\nOther')
  ctx.config.tasksFile = 'Made/End.md'
  await mastervault.mutations.addTask(ctx, { text: 'Plain', prio: 'huge' })
  assert.equal(notes['Made/End.md'], 'x\n- [ ] Plain\n')
  await assert.rejects(mastervault.mutations.addTask({ ...ctx, config: {} }, { text: 'x' }), { status: 400 })
})

test('notes: search, tasks, pictures, uploads and paths', async () => {
  const notes = { 'Made/Up.md': 'a\nb\nc\n- [ ] Water the plants' }
  const { ctx } = await connected({ tools: vault(notes) }, { attachments: 'Assets' })
  assert.deepEqual((await mastervault.actions.search(ctx, { q: 'up' })).map((hit) => [hit.path, hit.snippet]), [['Made/Up.md', 'some words'], ['Made/Other.md', '']])
  const [task] = await mastervault.actions.tasks(ctx)
  assert.deepEqual(task, { path: 'Made/Up.md', line: 4, done: false, text: 'Water the plants' })
  await mastervault.mutations.task(ctx, { ...task, done: true })
  await assert.rejects(mastervault.mutations.task(ctx, { ...task, line: 1, done: true }), { status: 409 })
  assert.equal((await mastervault.image(ctx, Buffer.from('Assets/x y.png').toString('base64url'))).type, 'image/png')
  assert.deepEqual(await mastervault.files.upload(ctx, '', '../a/b: c.png', Buffer.from('x')), { path: 'Assets/a b c.png' })
  for (const path of ['../x.md', '.obsidian/app.json', 'a//b.md', 'a\\b.md', '']) await assert.rejects(async () => mastervault.actions.note(ctx, { path }), { status: 400 })
})
