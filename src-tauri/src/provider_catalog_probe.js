const fs = await import('node:fs');
const path = await import('node:path');
const { TextDecoder } = await import('node:util');

const decoder = new TextDecoder('utf-8', { fatal: true });
const MAX_SOURCE_FILE_BYTES = 256 * 1024;
const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const FIXED_SOURCES = [
  'package.json',
  'dist/providers/catalog/index.generated.js',
  'dist/providers/rules/descriptors.json',
  'dist/constants/enums.js',
  'dist/factories/providerDescriptors.js',
  'dist/providers/catalog/loader.js',
];

function assert(condition) {
  if (!condition) throw new Error('Invalid selected provider source');
}

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function checkedPath(root, relative) {
  assert(typeof relative === 'string' && !path.isAbsolute(relative));
  const parts = relative.split(path.sep);
  assert(parts.length > 0 && parts.every((part) => part && part !== '.' && part !== '..'));
  let current = root;
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    const stat = fs.lstatSync(current);
    assert(!stat.isSymbolicLink());
    if (index + 1 === parts.length) assert(stat.isFile());
    else assert(stat.isDirectory());
  }
  const canonical = fs.realpathSync(current);
  assert(isWithin(root, canonical));
  return canonical;
}

function readBoundedSource(root, relative) {
  const file = checkedPath(root, relative);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    assert(stat.isFile() && stat.size <= MAX_SOURCE_FILE_BYTES);
    const buffer = Buffer.alloc(MAX_SOURCE_FILE_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const read = fs.readSync(fd, buffer, length, buffer.length - length, null);
      if (read === 0) break;
      length += read;
    }
    assert(length <= MAX_SOURCE_FILE_BYTES);
    const text = decoder.decode(buffer.subarray(0, length));
    assert(checkedPath(root, relative) === file);
    return { text, bytes: length };
  } finally {
    fs.closeSync(fd);
  }
}

function readRoster(index, name) {
  const pieces = index.split(`export const ${name} = [`);
  assert(pieces.length === 2);
  const body = pieces[1].split('];');
  assert(body.length >= 2);
  return body[0].split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const id = JSON.parse(line.trim().replace(/,$/, ''));
    assert(typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id));
    return id;
  });
}

function readSnapshot(root) {
  const files = Object.create(null);
  let total = 0;
  const read = (name) => {
    const source = readBoundedSource(root, name);
    total += source.bytes;
    assert(total <= MAX_SOURCE_BYTES);
    files[name] = source.text;
  };
  for (const name of FIXED_SOURCES) read(name);
  const index = files['dist/providers/catalog/index.generated.js'];
  const ids = [
    ...readRoster(index, 'CATALOG_PROVIDER_IDS'),
    ...readRoster(index, 'DECIDE_CATALOG_PROVIDER_IDS'),
  ];
  assert(ids.length > 0 && new Set(ids).size === ids.length);
  for (const id of ids) read(`dist/providers/catalog/${id}.json`);
  return files;
}

try {
  const [selectedNode, selectedPackage, selectedEntry] = process.argv.slice(1);
  assert(Object.keys(process.env).every((name) => name === 'PATH'));
  assert(process.platform === 'linux');
  assert(path.isAbsolute(selectedNode) && path.isAbsolute(selectedPackage) && path.isAbsolute(selectedEntry));
  assert(fs.realpathSync(selectedNode) === fs.realpathSync(process.execPath));
  assert(fs.statSync(selectedNode).isFile());
  const root = fs.realpathSync(selectedPackage);
  assert(fs.statSync(root).isDirectory());
  const before = readSnapshot(root);
  const manifest = JSON.parse(before['package.json']);
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.neurolink;
  assert(manifest.name === '@juspay/neurolink' && manifest.version === '13.20.6');
  assert(typeof bin === 'string' && bin && !path.isAbsolute(bin));
  const expectedEntry = fs.realpathSync(path.resolve(root, bin));
  assert(isWithin(root, expectedEntry));
  assert(expectedEntry === fs.realpathSync(selectedEntry));
  assert(JSON.stringify(before) === JSON.stringify(readSnapshot(root)));
  process.stdout.write(JSON.stringify({ files: before }));
} catch {
  process.exitCode = 1;
}
