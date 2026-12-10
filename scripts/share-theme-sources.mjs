import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, extname, relative, resolve, sep, basename } from 'node:path';
import ts from 'typescript';
import { workspaceArchive } from './workspace-cache.mjs';

const portable = path => path.split(sep).join('/');
const below = (root, file) => file === root || file.startsWith(root + sep);
const present = file => { try { lstatSync(file); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const sha = data => createHash('sha256').update(data).digest('hex');
const sourceTypes = new Set(['.astro', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.mts', '.cts', '.css']);
const omitted = new Set(['node_modules', '.git', '.astro', '.theme-workspace', 'dist', 'public', 'vendor', 'content', 'components', 'component']);
const relativeSpecifier = (from, to) => { const value = portable(relative(dirname(from), to)); return value.startsWith('.') ? value : './' + value; };

export function sourceFiles(root, excluded = new Set()) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    if (excluded.has(entry.name) || entry.name.startsWith('.')) return [];
    const path = resolve(root, entry.name);
    if (entry.isSymbolicLink()) return [];
    return entry.isDirectory() ? sourceFiles(path, excluded) : entry.isFile() ? [path] : [];
  });
}

function scriptParts(source, extension) {
  if (extension !== '.astro') return extension === '.css' ? [] : [{ start: 0, end: source.length, text: source }];
  const parts = [];
  const front = source.match(/^[\s\uFEFF]*?---\r?\n([\s\S]*?)\r?\n---/);
  if (front) { const start = source.indexOf(front[1]); parts.push({ start, end: start + front[1].length, text: front[1] }); }
  for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    const start = match.index + match[0].indexOf('>') + 1;
    parts.push({ start, end: start + match[1].length, text: match[1] });
  }
  return parts;
}

/** Read module references from syntax, including type-only imports and re-exports. */
export function moduleReferences(source, extension = '.ts') {
  if (extension === '.css') {
    return [...source.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g)].map(match => ({ specifier: match[1], typeOnly: false }));
  }
  const references = [];
  for (const { text } of scriptParts(source, extension)) {
    const file = ts.createSourceFile('source' + extension, text, ts.ScriptTarget.Latest, true, extension === '.tsx' || extension === '.jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (node, typeOnly = false) => {
      if (node && ts.isStringLiteralLike(node)) references.push({ specifier: node.text, typeOnly });
    };
    const visit = node => {
      if (ts.isImportDeclaration(node)) {
        const clause = node.importClause;
        const named = clause?.namedBindings;
        add(node.moduleSpecifier, Boolean(clause?.isTypeOnly || clause && !clause.name && named && ts.isNamedImports(named) && named.elements.length && named.elements.every(item => item.isTypeOnly)));
      } else if (ts.isExportDeclaration(node)) {
        const clause = node.exportClause;
        add(node.moduleSpecifier, Boolean(node.isTypeOnly || clause && ts.isNamedExports(clause) && clause.elements.length && clause.elements.every(item => item.isTypeOnly)));
      } else if (ts.isImportTypeNode(node)) {
        if (ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true);
      } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(file) === 'require' || node.expression.getText(file) === 'import.meta.resolve')) {
        add(node.arguments[0]);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return references;
}

/** Replace paths at the syntax level; page URLs and article bodies are not source imports. */
export function rewriteThemeSource(source, { root, themeRoot, componentRoot, from, to = from, component = false, cli = false, contentRoot = resolve(root, 'content'), paths = {} }) {
  const extension = extname(from);
  const scriptsRoot = resolve(root, 'scripts');
  const sourceRoot = resolve(themeRoot, 'src');
  const edits = [];
  function resolveAlias(value) {
    for (const [alias, targets] of Object.entries(paths)) {
      const star = alias.indexOf('*');
      const match = star < 0 ? value === alias : value.startsWith(alias.slice(0, star)) && value.endsWith(alias.slice(star + 1));
      if (!match || !targets.length) continue;
      const middle = star < 0 ? '' : value.slice(star, value.length - (alias.length - star - 1));
      return resolve(themeRoot, targets[0].replace('*', middle));
    }
    if (value.startsWith('@/')) return resolve(sourceRoot, value.slice(2));
  }
  function canonical(value, moduleLike = false, url = false) {
    if (cli && (moduleLike || url) && value.startsWith('@tools/')) return relativeSpecifier(to, resolve(scriptsRoot, value.slice(7))) + (value.endsWith('/') ? '/' : '');
    if (cli && (moduleLike || url) && value.startsWith('@content/')) return relativeSpecifier(to, resolve(contentRoot, value.slice(9))) + (value.endsWith('/') ? '/' : '');
    if (value.startsWith('/src/content/')) return '@content/' + value.slice('/src/content/'.length);
    if (value.startsWith('@content/') || value.startsWith('@components/') || value.startsWith('@theme/') || value.startsWith('@theme-root/') || value.startsWith('@tools/')) return value;
    if (!moduleLike && !url && ['.', '..', './', '../'].includes(value)) return value;
    const path = /^(?:\.\.?\/)/.test(value) || value === '.' || value === '..' ? resolve(dirname(from), value) : resolveAlias(value);
    if (!path) return value;
    if (below(componentRoot, path)) return '@components/' + portable(relative(componentRoot, path)) + (value.endsWith('/') ? '/' : '');
    const logicalContent = resolve(themeRoot, 'src/content');
    if (below(logicalContent, path)) return (cli ? relativeSpecifier(to, resolve(contentRoot, relative(logicalContent, path))) : '@content/' + portable(relative(logicalContent, path))) + (value.endsWith('/') ? '/' : '');
    if (below(scriptsRoot, path) && moduleLike) return cli ? relativeSpecifier(to, path) : '@tools/' + portable(relative(scriptsRoot, path));
    if (url && component && below(themeRoot, path)) return relativeSpecifier(to, path);
    if (moduleLike && component && below(sourceRoot, path)) return '@theme/' + portable(relative(sourceRoot, path));
    if (moduleLike && component && below(themeRoot, path)) return '@theme-root/' + portable(relative(themeRoot, path));
    return value;
  }
  for (const part of scriptParts(source, extension)) {
    const file = ts.createSourceFile(from + '.ts', part.text, ts.ScriptTarget.Latest, true, ['.tsx', '.jsx'].includes(extension) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    let needsGlob = false, needsLocation = false;
    function edit(start, end, text) { edits.push({ start: part.start + start, end: part.start + end, text }); }
    function visit(node) {
      if (ts.isCallExpression(node) && node.expression.getText(file) === 'import.meta.glob') {
        const patterns = node.arguments[0]?.getText(file) || '';
        if (/content\//.test(patterns) && !/normalize(?:Shared)?ContentGlob/.test(node.parent.expression?.getText(file) || '')) {
          edit(node.getStart(file), node.getStart(file), 'normalizeSharedContentGlob(');
          edit(node.end, node.end, ')');
          needsGlob = true;
        }
      }
      const literal = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
      const head = node.kind === ts.SyntaxKind.TemplateHead;
      if (literal || head) {
        const value = node.text;
        const parent = node.parent;
        const moduleLike = ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)
          || ts.isExternalModuleReference(parent)
          || ts.isCallExpression(parent) && ['import', 'require', 'import.meta.resolve'].includes(parent.expression.getText(file));
        const url = ts.isNewExpression(parent) && parent.expression.getText(file) === 'URL';
        const logicalPaths = basename(from) === 'resolve-theme-paths.mjs' && source.includes('export function resolveThemePaths(')
          || basename(from) === 'normalize-content-glob.ts' && source.includes('export function normalizeContentGlob');
        if (literal && !moduleLike && !logicalPaths && /^(?:\.\/)?src\/content(?:\/|$)/.test(value)) {
          const object = value.replace(/^(?:\.\/)?src\/content\/?/, '');
          edit(node.getStart(file), node.end, `contentDirectory(${JSON.stringify(object)})`);
          needsLocation = true;
        } else {
          const next = canonical(value, moduleLike, url);
          if (next !== value) {
            if (head) edit(node.getStart(file) + 1, node.end - 2, next.replaceAll('`', '\\`'));
            else edit(node.getStart(file), node.end, JSON.stringify(next));
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
    let imports = '';
    if (needsGlob) imports += "import { normalizeContentGlob as normalizeSharedContentGlob } from '@tools/content/normalize-content-glob.ts';\n";
    if (needsLocation) imports += `import { contentDirectory } from ${JSON.stringify(cli ? relativeSpecifier(to, resolve(scriptsRoot, 'content/content-location.mjs')) : '@tools/content/content-location.mjs')};\n`;
    if (imports) edit(0, 0, imports);
  }
  if (component) {
    for (const match of source.matchAll(/(?:@import\s+|url\(\s*)(['"])(\.{1,2}\/[^'"\r\n]+)\1/g)) {
      const value = match[2], next = canonical(value, true);
      if (next !== value) {
        const start = match.index + match[0].indexOf(match[1]) + 1;
        edits.push({ start, end: start + value.length, text: next });
      }
    }
  }
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const edit of edits) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
  return source;
}

function readTsconfig(themeRoot) {
  const file = resolve(themeRoot, 'tsconfig.json');
  if (!existsSync(file)) return { extends: 'astro/tsconfigs/strict' };
  const parsed = ts.readConfigFile(file, ts.sys.readFile);
  if (parsed.error) throw new Error(`无法读取 ${file}`);
  return parsed.config;
}

export function syncThemeAliases(root, config, id) {
  const project = config.projects[id], themeRoot = resolve(root, project.path), components = resolve(root, config.shared.components);
  const data = readTsconfig(themeRoot);
  data.compilerOptions ||= {};
  const paths = data.compilerOptions.paths ||= {};
  for (const [name, targets] of Object.entries(paths)) {
    if (targets.length === 1 && /node_modules\/\.pnpm\/.+\.d\.[cm]?ts$/.test(targets[0])) delete paths[name];
  }
  for (const key of Object.keys(paths)) if (/^@(components|theme|theme-root|content|tools)\//.test(key)) delete paths[key];
  for (const [logical, target] of Object.entries(project.componentMap || {})) {
    const value = [portable(relative(themeRoot, resolve(components, target)))];
    paths['@components/' + logical] = value;
    if (/\.(?:astro|[cm]?[jt]sx?)$/.test(logical)) paths['@components/' + logical.replace(/\.[^.]+$/, '')] = value;
  }
  paths['@components/*'] = ['./' + (project.components || 'src/components') + '/*', portable(relative(themeRoot, components)) + '/*'];
  paths['@theme/*'] = ['./src/*']; paths['@theme-root/*'] = ['./*'];
  paths['@content/*'] = [portable(relative(themeRoot, resolve(root, config.shared.content))) + '/*'];
  paths['@tools/*'] = [portable(relative(themeRoot, resolve(root, 'scripts'))) + '/*'];
  if (JSON.stringify(paths['*']) === JSON.stringify(['./node_modules/*'])) delete paths['*'];
  const parsed = ts.parseJsonConfigFileContent(data, ts.sys, themeRoot);
  const imports = new Set();
  if (Object.values(project.componentMap || {}).some(value => /\.[jt]sx$/.test(value))) { imports.add('react/jsx-runtime'); imports.add('react/jsx-dev-runtime'); }
  for (const target of Object.values(project.componentMap || {})) {
    const text = readFileSync(resolve(components, target), 'utf8');
    for (const match of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
      const name = match[1];
      if (!name.startsWith('.') && !name.startsWith('/') && !/^@(components|theme|theme-root|content|tools)\//.test(name) && !name.includes(':')) imports.add(name);
    }
  }
  for (const name of imports) {
    const result = ts.resolveModuleName(name, resolve(themeRoot, 'src/__shared-types.ts'), parsed.options, ts.sys).resolvedModule;
    if (result && /\.(?:d\.)?[cm]?tsx?$/.test(result.resolvedFileName)) paths[name] = [portable(relative(themeRoot, result.resolvedFileName))];
  }
  data.include = (data.include || ['.astro/types.d.ts', '**/*']).filter(value => !below(components, resolve(themeRoot, value)));
  for (const value of Object.values(project.componentMap || {})) data.include.push(portable(relative(themeRoot, resolve(components, value))));
  data.include = [...new Set(data.include)];
  writeFileSync(resolve(themeRoot, 'tsconfig.json'), JSON.stringify(data, null, 2) + '\n');
}

/** Keep private implementations in their themes; share identical sources used by multiple themes. */
export function shareThemeSources(root, config, id, record = () => {}, normalize = value => value) {
  const sharedRoot = resolve(root, config.shared.components);
  mkdirSync(sharedRoot, { recursive: true });
  const themes = Object.entries(config.projects).filter(([, project]) => project.type === 'theme' && existsSync(resolve(root, project.path, 'package.json')));
  const rows = [];
  const extensions = ['.astro', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.json', '.css', '.svg'];
  const candidates = name => [name, ...extensions.map(extension => name + extension), ...extensions.map(extension => name + '/index' + extension)];
  for (const [theme, project] of themes) {
    project.components ||= 'src/components';
    const themeRoot = resolve(root, project.path);
    const componentRoot = resolve(themeRoot, project.components);
    const paths = readTsconfig(themeRoot).compilerOptions?.paths || {};
    const known = new Map();
    const add = (logical, source) => {
      if (known.has(logical)) return;
      const raw = readFileSync(source);
      const local = resolve(componentRoot, logical);
      const options = { root, themeRoot, componentRoot, contentRoot: resolve(root, config.shared.content), paths, from: local };
      const own = sourceTypes.has(extname(source)) ? rewriteThemeSource(normalize(raw.toString(), source), options) : raw;
      const common = sourceTypes.has(extname(source)) ? rewriteThemeSource(normalize(raw.toString(), source), { ...options, to: resolve(sharedRoot, logical), component: true }) : raw;
      const row = { theme, project, logical, source, local, own: Buffer.from(own), common: Buffer.from(common) };
      row.hash = sha(row.common);
      known.set(logical, row);
      rows.push(row);
      return row;
    };
    for (const file of sourceFiles(componentRoot)) add(portable(relative(componentRoot, file)), file);
    for (const [logical, target] of Object.entries(project.componentMap || {})) {
      const source = resolve(sharedRoot, target);
      if (known.has(logical)) {
        if (!readFileSync(source).equals(readFileSync(known.get(logical).source))) throw new Error(`本地组件与已登记公共组件同时存在且不同：${theme}/${logical}`);
      } else add(logical, source);
    }
    // Include explicitly referenced shared helpers and their component dependencies.
    const queue = [...sourceFiles(themeRoot, omitted).filter(file => sourceTypes.has(extname(file))).map(file => readFileSync(file, 'utf8')), ...[...known.values()].map(row => row.common.toString())];
    for (let index = 0; index < queue.length; index++) {
      for (const match of queue[index].matchAll(/["'`]@components\/([^"'`]+)["'`]/g)) {
        const name = match[1].split('?')[0];
        if (/[*{}$]/.test(name) || candidates(name).some(candidate => known.has(candidate))) continue;
        const target = candidates(name).find(candidate => below(sharedRoot, resolve(sharedRoot, candidate)) && existsSync(resolve(sharedRoot, candidate)) && lstatSync(resolve(sharedRoot, candidate)).isFile());
        if (!target) continue;
        const row = add(target, resolve(sharedRoot, target));
        if (row) queue.push(row.common.toString());
      }
    }
    project.componentMap = {};
  }
  const groups = new Map();
  for (const row of rows) {
    const group = groups.get(row.hash) || [];
    group.push(row);
    groups.set(row.hash, group);
  }
  const shared = new Map();
  for (const group of groups.values()) {
    if (new Set(group.map(row => row.theme)).size < 2) continue;
    const first = group[0];
    let target = first.logical;
    if (shared.has(target) && !shared.get(target).equals(first.common)) {
      const extension = extname(target);
      target = target.slice(0, -extension.length) + '.' + first.hash.slice(0, 8) + extension;
    }
    shared.set(target, first.common);
    for (const row of group) { row.target = target; row.project.componentMap[row.logical] = target; }
  }
  // Preserve retired implementations outside the source tree before removing old union files.
  for (const file of sourceFiles(sharedRoot)) {
    const logical = portable(relative(sharedRoot, file));
    const planned = shared.get(logical);
    if (planned && planned.equals(readFileSync(file))) continue;
    const bytes = readFileSync(file);
    const archive = resolve(workspaceArchive(root, 'components', sha(bytes).slice(0, 12)), logical);
    mkdirSync(dirname(archive), { recursive: true });
    if (!existsSync(archive)) writeFileSync(archive, bytes);
    unlinkSync(file);
  }
  for (const [logical, bytes] of shared) {
    const file = resolve(sharedRoot, logical);
    mkdirSync(dirname(file), { recursive: true });
    if (!existsSync(file) || !readFileSync(file).equals(bytes)) writeFileSync(file, bytes);
  }
  for (const [, project] of themes) {
    const directory = resolve(root, project.path, project.components);
    if (present(directory) && lstatSync(directory).isSymbolicLink()) unlinkSync(directory);
    mkdirSync(directory, { recursive: true });
  }
  for (const row of rows) {
    if (row.target) {
      if (present(row.local)) unlinkSync(row.local);
      continue;
    }
    mkdirSync(dirname(row.local), { recursive: true });
    if (!existsSync(row.local) || !readFileSync(row.local).equals(row.own)) {
      writeFileSync(row.local, row.own);
      record({ action: 'component-local', project: row.theme, target: portable(relative(root, row.local)), bytes: row.own.length, sha256: sha(row.own) });
    }
  }
  const removeEmpty = directory => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) if (entry.isDirectory()) removeEmpty(resolve(directory, entry.name));
    if (directory !== sharedRoot && !readdirSync(directory).length) rmdirSync(directory);
  };
  removeEmpty(sharedRoot);
  for (const [theme, project] of themes) {
    const themeRoot = resolve(root, project.path);
    const componentRoot = resolve(themeRoot, project.components);
    const paths = readTsconfig(themeRoot).compilerOptions?.paths || {};
    for (const file of sourceFiles(themeRoot, omitted).filter(file => sourceTypes.has(extname(file)))) {
      const before = readFileSync(file, 'utf8');
      const after = rewriteThemeSource(normalize(before, file), { root, themeRoot, componentRoot, contentRoot: resolve(root, config.shared.content), from: file, paths, cli: !below(resolve(themeRoot, 'src'), file) });
      if (after !== before) writeFileSync(file, after);
    }
    syncThemeAliases(root, config, theme);
  }
  return config.projects[id]?.componentMap || {};
}
