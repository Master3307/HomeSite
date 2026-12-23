import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import Database from 'better-sqlite3'

import backup from '../server/services/backup.cjs'

test('a backup leaves out what can be downloaded or built again, and keeps the data', () => {
  for (const path of ['.cache/pnpm/index', '.cache/corepack/v1/x', '.npm/_prebuilds/a', 'node_modules/a', 'dist/index.html', 'server/services/db/hub-sessions.json', 'server/services/db/x.tmp']) assert.equal(backup.isExcluded(path), true, path)
  for (const path of ['.env', 'server/services/db/accounts.sqlite', 'server/services/db/levels.csv', 'server/services/avatars/1.webp', '.logs/activity.jsonl']) assert.equal(backup.isExcluded(path), false, path)
})

test('newer files here stay when merging an older backup', () => {
  const older = { status: 'differs', backupTime: 100, localTime: 300, exportedAt: 200 }
  assert.deepEqual(backup.sidesOf(older), { newest: 'local', sinceExport: 'local' })
  // Newer than the backup's file, but from before the export: only "newest" keeps it.
  assert.deepEqual(backup.sidesOf({ ...older, localTime: 150 }), { newest: 'local', sinceExport: 'backup' })
  assert.deepEqual(backup.sidesOf({ ...older, localTime: 50 }), { newest: 'backup', sinceExport: 'backup' })
  assert.deepEqual(backup.sidesOf({ ...older, status: 'new', localTime: 0 }), { newest: 'backup', sinceExport: 'backup' })
})

test('merging an older account keeps the newer profile, restoring takes the backup', (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'homesite-backup-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  const make = (name, updated) => {
    const db = new Database(path.join(folder, `${name}.sqlite`))
    db.exec('CREATE TABLE users (id TEXT, discord_user_id TEXT, avatar_path TEXT, username TEXT, email TEXT, taps INTEGER, created_at TEXT, updated_at TEXT, last_login_at TEXT)')
    db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run('a', '1', null, name, null, name === 'old' ? 9 : 5, '2026-01-01', updated, updated)
    return db
  }
  make('old', '2026-02-01').close()
  const local = make('new', '2026-03-01')
  const report = { usersMerged: 0, usersAdded: 0, usersSkipped: 0, rowsAdded: 0, rowsMerged: 0, rowsRestored: 0, tablesCreated: [], avatarRenames: [] }
  const file = path.join(folder, 'old.sqlite')
  const user = () => local.prepare('SELECT username, taps FROM users').get()
  backup.mergeAccounts(local, file, new Set(['1']), report, 'merge')
  assert.deepEqual({ ...user() }, { username: 'new', taps: 9 })
  backup.mergeAccounts(local, file, new Set(['1']), report, 'restore')
  assert.equal(user().username, 'old')
  local.close()
})
