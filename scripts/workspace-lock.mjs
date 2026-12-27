import { stringify } from 'yaml';

export const dependencySections = ['dependencies', 'devDependencies', 'optionalDependencies'];

// pnpm 12 may keep a package-manager bootstrap lock before the project lock.
export function serializeLockfile(data) {
  return (data.length > 1 ? '---\n' : '') + data.map(doc => stringify(doc, { lineWidth: 0 })).join('---\n');
}

// The same file: URL occurs in package keys, peer suffixes and resolution values.
export function relocateArchives(lock, mappings) {
  if (!mappings.length) return lock;
  function rewrite(value) {
    if (typeof value === 'string') return mappings.reduce((text, { from, to }) => text.replaceAll(from, to), value);
    if (Array.isArray(value)) return value.map(rewrite);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [rewrite(key), rewrite(entry)]));
    return value;
  }
  return rewrite(lock);
}
