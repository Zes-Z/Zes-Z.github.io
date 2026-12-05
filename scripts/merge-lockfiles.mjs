import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseAllDocuments, stringify } from 'yaml';

const sections = ['dependencies', 'devDependencies', 'optionalDependencies'];

/** Reuse a standalone project's locked versions instead of resolving its graph again. */
export function mergeThemeLockfile(root, source, projectPath, manifest) {
  if (!source) return false;
  const incoming = parseAllDocuments(source).findLast(document => document.getIn(['importers', '.']));
  if (!incoming || incoming.errors.length) return false;
  const addition = incoming.toJS();
  const importer = addition.importers['.'];
  for (const section of sections) {
    if (Object.keys(importer[section] || {}).length !== Object.keys(manifest[section] || {}).length) return false;
    for (const [name, specifier] of Object.entries(manifest[section] || {})) {
      const entry = importer[section]?.[name];
      if (!entry || !specifier.startsWith('file:') && entry.specifier !== specifier) return false;
      entry.specifier = specifier;
    }
  }
  const file = resolve(root, 'pnpm-lock.yaml');
  if (!existsSync(file)) return false;
  const documents = parseAllDocuments(readFileSync(file, 'utf8'));
  const position = documents.findLastIndex(document => document.get('importers'));
  if (position < 0 || documents.some(document => document.errors.length)) return false;
  const data = documents.map(document => document.toJS());
  const lock = data[position];
  if (lock.lockfileVersion !== addition.lockfileVersion) return false;
  // A local archive must keep the root workspace's canonical tarball location.
  const mappings = [];
  for (const section of sections) for (const [name, specifier] of Object.entries(manifest[section] || {})) {
    if (!specifier.startsWith('file:')) continue;
    const version = importer[section][name].version;
    const from = version.match(/^file:.*?\.tgz/)?.[0];
    const path = resolve(root, projectPath, specifier.slice(5));
    const to = 'file:' + path.slice(root.length + 1).replaceAll('\\', '/');
    if (from && from !== to) mappings.push([from, to]);
  }
  const rewrite = value => {
    if (typeof value === 'string') return mappings.reduce((text, [from, to]) => text.replaceAll(from, to), value);
    if (Array.isArray(value)) return value.map(rewrite);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [rewrite(key), rewrite(entry)]));
    return value;
  };
  const migrated = rewrite(addition);
  for (const section of ['packages', 'snapshots']) {
    lock[section] ||= {};
    for (const [key, entry] of Object.entries(migrated[section] || {})) lock[section][key] ??= entry;
  }
  lock.importers[projectPath] = migrated.importers['.'];
  writeFileSync(file, (data.length > 1 ? '---\n' : '') + data.map(document => stringify(document, { lineWidth: 0 })).join('---\n'));
  return true;
}
