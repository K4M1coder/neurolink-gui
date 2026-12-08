import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import * as fs from 'node:fs';
import * as path from 'node:path';

const helper = resolve('src-tauri/src/account_store_probe.js');
const fixtureParent = resolve('src-tauri/tests');
const [secret] = ['synthetic-access-secret'];

function fixture(run, parent = fixtureParent) {
  const home = mkdtempSync(join(parent, '.account-store-'));
  try {
    const dir = join(home, '.neurolink');
    mkdirSync(dir);
    run({ home, dir, file: join(dir, 'tokens.json') });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function inspect(home, file = null) {
  const script = readFileSync(helper, 'utf8');
  const env = { HOME: home, USERPROFILE: home };
  for (const key of ['SystemRoot', 'WINDIR', 'PATH']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return spawnSync(process.execPath, ['-e', script, JSON.stringify(file)], {
    encoding: 'utf8', env, timeout: 10000, maxBuffer: 13 * 1024 * 1024,
  });
}

function encode(doc, home, encoding) {
  const text = JSON.stringify(doc);
  if (encoding === 'plain-json') return text;
  const hash = createHash('sha256').update(`${home}-neurolink-token-store`);
  if (encoding === 'utf8-obfuscation') {
    const key = hash.digest();
    const bytes = Buffer.from(text);
    for (let i = 0; i < bytes.length; i++) bytes[i] ^= key[i % key.length];
    return `nlts2:${bytes.toString('base64')}`;
  }
  const key = hash.digest('hex');
  return Buffer.from(Array.from(text, (c, i) => c.charCodeAt(0) ^ key.charCodeAt(i % key.length))).toString('base64');
}

const doc = { version: '2.0', providers: {
  'café': { tokens: { accessToken: secret, refreshToken: 'synthetic-refresh', expiresAt: 9e15 }, disabled: false },
  absent: { tokens: {} },
  empty: { tokens: { accessToken: '' } },
} };

for (const encoding of ['plain-json', 'utf8-obfuscation', 'legacy-obfuscation']) {
  test(`reads ${encoding} without changing bytes or directory entries`, () => fixture(({ home, dir, file }) => {
    const contents = encode(doc, home, encoding);
    writeFileSync(file, contents);
    const entries = readdirSync(dir);
    const result = inspect(home, file);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      status: 'found', path: file, schemaVersion: '2.0', encoding,
      rows: [
        { key: 'café', hasAccessToken: true, disabled: false, expiresAt: 9e15 },
        { key: 'absent', hasAccessToken: false, disabled: null, expiresAt: null },
        { key: 'empty', hasAccessToken: true, disabled: null, expiresAt: null },
      ],
    });
    assert(!result.stdout.includes(secret));
    assert(!result.stdout.includes('synthetic-refresh'));
    assert.equal(readFileSync(file, 'utf8'), contents);
    assert.deepEqual(readdirSync(dir), entries);
  }));
}

test('default path reports explicit missing and relative file fails privately', () => fixture(({ home, file }) => {
  const missing = inspect(home);
  assert.equal(missing.status, 0, missing.stderr);
  assert.deepEqual(JSON.parse(missing.stdout), { status: 'missing', path: file });
  const invalid = inspect(home, 'relative-private');
  assert.notEqual(invalid.status, 0);
  assert.equal(invalid.stdout, '');
  assert(!invalid.stderr.includes('relative-private'));
}));

test('default missing store does not create its parent directory', () => {
  const home = mkdtempSync(join(fixtureParent, '.account-store-'));
  try {
    const before = readdirSync(home);
    const result = inspect(home);
    assert.equal(result.status, 0);
    assert.deepEqual(JSON.parse(result.stdout), {
      status: 'missing', path: join(home, '.neurolink', 'tokens.json'),
    });
    assert.deepEqual(readdirSync(home), before);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

for (const key of [' \t\n', '\ufeff', 'private\0key', '🔑'.repeat(4097)]) {
  test(`rejects invalid projected key ${JSON.stringify(key.slice(0, 10))}`, () => fixture(({ home, dir, file }) => {
    const contents = JSON.stringify({ version: '2.0', providers: { [key]: { tokens: {} } } });
    writeFileSync(file, contents);
    const before = readdirSync(dir);
    const result = inspect(home, file);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
    assert.equal(readFileSync(file, 'utf8'), contents);
    assert.deepEqual(readdirSync(dir), before);
  }));
}

test('accepts a key at the 8192 UTF-16 unit boundary', () => fixture(({ home, file }) => {
  const key = '🔑'.repeat(4096);
  writeFileSync(file, JSON.stringify({ version: '2.0', providers: { [key]: { tokens: {} } } }));
  const result = inspect(home, file);
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).rows[0].key, key);
}));

for (const [source, kind] of [['request', 'oversized'], ['default', 'oversized'], ['request', 'NUL'], ['default', 'NUL']]) {
  test(`rejects ${kind} ${source} path before filesystem access`, () => {
    const badPath = kind === 'oversized' ? resolve(fixtureParent, '🔑'.repeat(4097)) : `${fixtureParent}\0private`;
    let reads = 0;
    let output = '';
    const fakeFs = { ...fs, lstatSync() { reads++; const error = new Error(); error.code = 'ENOENT'; throw error; } };
    const fakeProcess = {
      argv: ['node', JSON.stringify(source === 'request' ? badPath : null)],
      stdout: { write(value) { output += value; } },
      exitCode: 0,
    };
    runInNewContext(readFileSync(helper, 'utf8'), {
      require(name) {
        if (name === 'node:fs') return fakeFs;
        if (name === 'node:os') return { homedir: () => source === 'default' ? badPath : fixtureParent };
        if (name === 'node:path') return path;
        if (name === 'node:crypto') return { createHash };
        if (name === 'node:util') return { TextDecoder };
        throw new Error('unexpected builtin');
      },
      process: fakeProcess, Buffer,
    });
    assert.equal(fakeProcess.exitCode, 1);
    assert.equal(reads, 0);
    assert.equal(output, '');
  });
}

test('invalid stores fail privately and remain unchanged', () => fixture(({ home, dir, file }) => {
  const bad = [
    '{corrupt synthetic-secret',
    JSON.stringify({ version: '3.0', providers: {} }),
    JSON.stringify({ version: '2.0', providers: { a: { tokens: { accessToken: 1 } } } }),
    JSON.stringify({ version: '2.0', providers: { a: { tokens: {}, disabled: 'yes' } } }),
    JSON.stringify({ version: '2.0', providers: { a: { tokens: { expiresAt: 'bad' } } } }),
    JSON.stringify({ version: '2.0', providers: { a: { tokens: { refreshToken: 123 } } } }),
    JSON.stringify({ version: '2.0', providers: { a: { tokens: {}, disabledAt: 'bad' } } }),
    JSON.stringify({ version: '2.0', providers: { a: { tokens: { refreshToken: 'x'.repeat(8193) } } } }),
    JSON.stringify({ version: '2.0', providers: Object.fromEntries(Array.from({ length: 4097 }, (_, i) => [i, { tokens: {} }])) }),
    JSON.stringify({ version: '2.0', providers: { ['x'.repeat(8193)]: { tokens: {} } } }),
    'nlts2:not-base64!',
    encode(doc, home, 'utf8-obfuscation').slice(6),
    'x'.repeat(8 * 1024 * 1024 + 1),
  ];
  for (const contents of bad) {
    writeFileSync(file, contents);
    const entries = readdirSync(dir);
    const result = inspect(home, file);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
    assert(!result.stderr.includes('synthetic-secret'));
    assert.equal(readFileSync(file, 'utf8'), contents);
    assert.deepEqual(readdirSync(dir), entries);
  }
}));

test('rejects directories and invalid UTF-8 rather than reporting missing', () => fixture(({ home, dir, file }) => {
  assert.notEqual(inspect(home, dir).status, 0);
  writeFileSync(file, Buffer.from([0xff, 0xfe]));
  assert.notEqual(inspect(home, file).status, 0);
}));

test('rejects a Linux FIFO privately without blocking or changing it', {
  skip: process.platform !== 'linux',
}, () => fixture(({ home, dir, file }) => {
  const created = spawnSync('/usr/bin/mkfifo', [file], { encoding: 'utf8', timeout: 10000 });
  assert.ifError(created.error);
  assert.equal(created.status, 0, created.stderr);
  const before = lstatSync(file, { bigint: true });
  const entries = readdirSync(dir);
  const result = inspect(home, file);
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  const after = lstatSync(file, { bigint: true });
  assert(after.isFIFO());
  for (const field of ['dev', 'ino', 'mode', 'size', 'mtimeNs', 'ctimeNs']) {
    assert.equal(after[field], before[field]);
  }
  assert.deepEqual(readdirSync(dir), entries);
}, tmpdir()));

test('unreadable POSIX stores fail privately without changing permissions or bytes', {
  skip: process.platform === 'win32' || process.getuid() === 0,
}, () => fixture(({ home, dir, file }) => {
  const contents = JSON.stringify(doc);
  writeFileSync(file, contents);
  const entries = readdirSync(dir);
  chmodSync(file, 0);
  const before = lstatSync(file, { bigint: true });
  try {
    const result = inspect(home, file);
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, '');
    const after = lstatSync(file, { bigint: true });
    for (const field of ['dev', 'ino', 'mode', 'size', 'mtimeNs', 'ctimeNs']) {
      assert.equal(after[field], before[field]);
    }
    assert.deepEqual(readdirSync(dir), entries);
  } finally {
    chmodSync(file, 0o600);
  }
  assert.equal(readFileSync(file, 'utf8'), contents);
}, tmpdir()));

test('rejects a symbolic link rather than following it', (t) => fixture(({ home, dir, file }) => {
  writeFileSync(file, JSON.stringify(doc));
  const link = join(dir, 'link.json');
  try {
    symlinkSync(file, link, 'file');
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') {
      t.skip('symbolic link creation is not permitted');
      return;
    }
    throw error;
  }
  const before = readdirSync(dir);
  const result = inspect(home, link);
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
  assert.deepEqual(readdirSync(dir), before);
  assert.equal(readFileSync(file, 'utf8'), JSON.stringify(doc));
}));

test('modern codec preserves Unicode while legacy truncation is not certified', () => fixture(({ home, file }) => {
  const unicode = { version: '2.0', providers: { '心': { tokens: { accessToken: '🔑' } } } };
  writeFileSync(file, encode(unicode, home, 'utf8-obfuscation'));
  const modern = inspect(home, file);
  assert.equal(modern.status, 0);
  assert.equal(JSON.parse(modern.stdout).rows[0].key, '心');
  // The SDK's legacy writer truncates UTF-16 code units, so recovery is not
  // possible in general; a legacy result is not proof of intact Unicode.
  const original = JSON.stringify(unicode);
  const key = createHash('sha256').update(`${home}-neurolink-token-store`).digest('hex');
  const bytes = Buffer.alloc(original.length);
  for (let i = 0; i < original.length; i++) bytes[i] = original.charCodeAt(i) ^ key.charCodeAt(i % key.length);
  writeFileSync(file, bytes.toString('base64'));
  const legacy = inspect(home, file);
  if (legacy.status === 0) {
    const snapshot = JSON.parse(legacy.stdout);
    assert.equal(snapshot.encoding, 'legacy-obfuscation');
    assert.notEqual(snapshot.rows[0].key, '心');
  } else {
    assert.equal(legacy.stdout, '');
  }
}));

test('large genuine Latin-1 legacy projection can exceed nine MiB', () => fixture(({ home, file }) => {
  const providers = Object.fromEntries(Array.from({ length: 770 }, (_, i) =>
    [`${'é'.repeat(7790)}${i}`, { tokens: {} }]));
  const text = JSON.stringify({ version: '2.0', providers });
  const key = createHash('sha256').update(`${home}-neurolink-token-store`).digest('hex');
  const bytes = Buffer.allocUnsafe(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
  const encoded = bytes.toString('base64');
  assert(Buffer.byteLength(encoded) <= 8 * 1024 * 1024);
  writeFileSync(file, encoded);
  const result = inspect(home, file);
  assert.equal(result.status, 0, result.stderr);
  assert(Buffer.byteLength(result.stdout) > 9 * 1024 * 1024);
  assert(Buffer.byteLength(result.stdout) < 13 * 1024 * 1024);
  assert.equal(JSON.parse(result.stdout).rows.length, 770);
  assert.equal(readFileSync(file, 'utf8'), encoded);
}));
