'use strict';
// This script runs in the selected Node runtime. It never loads SDK code.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { TextDecoder } = require('node:util');
const LIMIT = 8 * 1024 * 1024;
const FIELD_LIMIT = 8192;
const utf8 = new TextDecoder('utf-8', { fatal: true });

function assert(value) {
  if (!value) throw new Error('Invalid account store');
}
function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function sameStat(a, b) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
    a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
}
function readSnapshot(file) {
  let first;
  try {
    first = fs.lstatSync(file, { bigint: true });
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  assert(first.isFile() && !first.isSymbolicLink() && first.size <= BigInt(LIMIT));
  const fd = fs.openSync(file, fs.constants.O_RDONLY |
    (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  try {
    const before = fs.fstatSync(fd, { bigint: true });
    assert(before.isFile() && sameStat(first, before) && before.size <= BigInt(LIMIT));
    const data = Buffer.alloc(LIMIT + 1);
    let length = 0;
    while (length < data.length) {
      const count = fs.readSync(fd, data, length, data.length - length, null);
      if (!count) break;
      length += count;
    }
    const after = fs.fstatSync(fd, { bigint: true });
    const current = fs.lstatSync(file, { bigint: true });
    assert(length <= LIMIT && BigInt(length) === before.size &&
      current.isFile() && !current.isSymbolicLink() &&
      sameStat(before, after) && sameStat(before, current));
    return data.subarray(0, length);
  } finally {
    fs.closeSync(fd);
  }
}
function strictBase64(input) {
  assert(input.length > 0 && input.length % 4 === 0 &&
    /^[A-Za-z0-9+/]*={0,2}$/.test(input));
  const bytes = Buffer.from(input, 'base64');
  assert(bytes.toString('base64') === input);
  return bytes;
}
function decode(data, home) {
  const text = utf8.decode(data).trim();
  if (text.startsWith('{')) return { encoding: 'plain-json', value: JSON.parse(text) };
  const modern = text.startsWith('nlts2:');
  const bytes = strictBase64(modern ? text.slice(6) : text);
  const digest = createHash('sha256').update(`${home}-neurolink-token-store`);
  const key = modern ? digest.digest() : Buffer.from(digest.digest('hex'), 'ascii');
  for (let i = 0; i < bytes.length; i++) bytes[i] ^= key[i % key.length];
  return {
    encoding: modern ? 'utf8-obfuscation' : 'legacy-obfuscation',
    value: JSON.parse(modern ? utf8.decode(bytes) : bytes.toString('latin1')),
  };
}
function validateFields(root) {
  const pending = [root];
  let count = 0;
  while (pending.length) {
    const value = pending.pop();
    assert(++count <= LIMIT);
    if (typeof value === 'string') assert(value.length <= FIELD_LIMIT);
    else if (typeof value === 'number') assert(Number.isFinite(value));
    else if (value !== null && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        assert(key.length <= FIELD_LIMIT);
        pending.push(child);
      }
    } else assert(value === null || typeof value === 'boolean');
  }
}
function project(value) {
  assert(object(value) && value.version === '2.0' && object(value.providers));
  validateFields(value);
  assert(!Object.hasOwn(value, 'lastModified') || typeof value.lastModified === 'number');
  const entries = Object.entries(value.providers);
  assert(entries.length <= 4096);
  return entries.map(([key, entry]) => {
    assert(key.trim().length > 0 && !key.includes('\0') && object(entry) && object(entry.tokens));
    const tokens = entry.tokens;
    for (const field of ['accessToken', 'refreshToken', 'tokenType', 'scope']) {
      assert(!Object.hasOwn(tokens, field) || typeof tokens[field] === 'string');
    }
    assert(!Object.hasOwn(tokens, 'expiresAt') || typeof tokens.expiresAt === 'number' && Number.isFinite(tokens.expiresAt));
    assert(!Object.hasOwn(entry, 'disabled') || typeof entry.disabled === 'boolean');
    for (const field of ['createdAt', 'lastAccessed', 'disabledAt']) {
      assert(!Object.hasOwn(entry, field) || typeof entry[field] === 'number');
    }
    assert(!Object.hasOwn(entry, 'disabledReason') || typeof entry.disabledReason === 'string');
    return {
      key,
      hasAccessToken: Object.hasOwn(tokens, 'accessToken'),
      disabled: Object.hasOwn(entry, 'disabled') ? entry.disabled : null,
      expiresAt: Object.hasOwn(tokens, 'expiresAt') ? tokens.expiresAt : null,
    };
  });
}
try {
  const [argument] = process.argv.slice(1);
  const requested = JSON.parse(argument);
  assert(requested === null || typeof requested === 'string' && requested.length <= FIELD_LIMIT && path.isAbsolute(requested) && !requested.includes('\0'));
  const home = os.homedir();
  assert(typeof home === 'string' && path.isAbsolute(home));
  const file = requested === null ? path.join(home, '.neurolink', 'tokens.json') : requested;
  assert(file.length <= FIELD_LIMIT && !file.includes('\0'));
  const data = readSnapshot(file);
  if (data === null) process.stdout.write(JSON.stringify({ status: 'missing', path: file }));
  else {
    const { encoding, value } = decode(data, home);
    process.stdout.write(JSON.stringify({ status: 'found', path: file, schemaVersion: '2.0', encoding, rows: project(value) }));
  }
} catch {
  process.exitCode = 1;
}
