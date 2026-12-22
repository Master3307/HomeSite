// Connecting a /dash integration through the real routes: only the login that started it can finish it, tokens never reach the browser.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createRequire } from 'node:module'

process.env.DISCORD_USER_ID = '1'
process.env.DASH_PRIVATE_INTEGRATIONS = 'on'
process.env.API_ORIGIN = 'https://api.example.test'
process.env.FRONTEND_ORIGIN = 'https://home.example.test'
process.env.INTERNAL_API_KEY ||= 'only-for-this-test-only-for-this-test'

const require = createRequire(import.meta.url)
const express = require('express')
const Database = require('better-sqlite3')
const { registerDashIntegrations } = require('../server/services/dashIntegrations.cjs')

const people = { a: { user_id: 'ua', discord_user_id: '1' }, b: { user_id: 'ub', discord_user_id: '2' } }
const db = new Database(':memory:')
let service
let site
let api
let there

const listen = (handler) => new Promise((done) => {
  const server = http.createServer(handler)
  server.listen(0, '127.0.0.1', () => done(server))
})

before(async () => {
  service = await listen((req, res) => {
    let body = ''
    req.on('data', (part) => (body += part))
    req.on('end', () => {
      const send = (status, data) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
      if (req.url === '/.well-known/oauth-authorization-server') return send(200, { authorization_endpoint: `${there}/oauth/authorize`, token_endpoint: `${there}/oauth/token`, registration_endpoint: `${there}/oauth/register` })
      if (req.url === '/oauth/register') return send(201, { client_id: 'c1' })
      if (req.url === '/oauth/token') return new URLSearchParams(body).get('code') === 'good' ? send(200, { access_token: 'SECRET-ACCESS', refresh_token: 'SECRET-REFRESH', expires_in: 3600 }) : send(400, { error: 'invalid_grant' })
      if (req.url === '/mcp') return send(200, { result: { structuredContent: { day: '2026-12-22', totals: { kcal: 5 }, entries: [] }, content: [] } })
      return send(404, {})
    })
  })
  there = `http://127.0.0.1:${service.address().port}`
  const app = express()
  app.use(express.json())
  const pass = (_req, _res, next) => next()
  registerDashIntegrations(app, { getRequestSession: (req) => people[req.get('X-Person')] ?? null, getDatabase: () => db, requireStorage: pass, limiter: pass })
  site = await listen(app)
  api = `http://127.0.0.1:${site.address().port}`
})
after(() => {
  service.close()
  site.close()
})

const as = (person, path, options = {}) => fetch(`${api}${path}`, { redirect: 'manual', ...options, headers: { 'X-Person': person, Origin: 'https://home.example.test', ...(options.body ? { 'Content-Type': 'application/json' } : {}) } })
const start = async (person, extra = {}) => {
  const response = await as(person, '/account/dash/integrations/connect', { method: 'POST', body: JSON.stringify({ kind: 'foodtracker', url: `${there}/some/page`, back: '/dash', ...extra }) })
  return { status: response.status, ...(await response.json()) }
}
const list = async (person) => (await (await as(person, '/account/dash/integrations')).json()).items

test('someone else can not finish a connection, the one who started it can, once', async () => {
  const { address } = await start('a')
  const url = new URL(address)
  assert.equal(url.searchParams.get('redirect_uri'), 'https://api.example.test/dash/integrations/connected')
  const way = `/dash/integrations/connected?state=${url.searchParams.get('state')}&code=good`
  for (const person of ['b', 'nobody']) {
    const refused = await as(person, way)
    assert.equal(refused.status, 303)
    assert.match(refused.headers.get('location'), /connected=failed$/)
  }
  assert.deepEqual([await list('a'), await list('b')], [[], []])

  const done = await as('a', way)
  const id = /^https:\/\/home\.example\.test\/dash\?connected=(int-.+)$/.exec(done.headers.get('location'))?.[1]
  assert.ok(id, done.headers.get('location'))
  const items = await list('a')
  assert.equal(items.length, 1)
  assert.equal(items[0].url, there)
  assert.ok(!JSON.stringify(items).includes('SECRET'))
  assert.ok(!db.prepare('SELECT sealed_secret FROM dash_integrations').get().sealed_secret.includes('SECRET'))
  assert.match((await as('a', way)).headers.get('location'), /connected=failed$/, 'a code works once')

  assert.equal((await (await as('a', `/dash/integrations/${id}/day`)).json()).totals.kcal, 5)
  assert.equal((await as('b', `/dash/integrations/${id}/day`)).status, 404)

  // Connecting it again keeps the integration (and the widgets that use it).
  const again = new URL((await start('a', { id })).address)
  await as('a', `/dash/integrations/connected?state=${again.searchParams.get('state')}&code=good`)
  assert.deepEqual((await list('a')).map((item) => item.id), [id])
})

test('refused there, a bad code, and a way back to another site', async () => {
  const refused = new URL((await start('a')).address).searchParams.get('state')
  assert.match((await as('a', `/dash/integrations/connected?state=${refused}&error=access_denied`)).headers.get('location'), /connected=denied$/)
  const bad = new URL((await start('a')).address).searchParams.get('state')
  assert.match((await as('a', `/dash/integrations/connected?state=${bad}&code=bad`)).headers.get('location'), /connected=failed$/)
  const other = new URL((await start('a', { back: '//evil.example' })).address).searchParams.get('state')
  assert.match((await as('a', `/dash/integrations/connected?state=${other}&code=good`)).headers.get('location'), /^https:\/\/home\.example\.test\/dash\?/)
})

test('it is added with Connect only, and other kinds are not', async () => {
  const typed = await as('a', '/account/dash/integrations', { method: 'POST', body: JSON.stringify({ kind: 'foodtracker', url: there, secrets: { refreshToken: 'x' } }) })
  assert.equal(typed.status, 400)
  assert.equal((await start('a', { kind: 'gotify' })).status, 400)
})
