import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, extname, relative, resolve, sep, basename } from 'node:path';
import ts from 'typescript';

const portable = path => path.split(sep).join('/');
const below = (root, file) => file === root || file.startsWith(root + sep);
const present = file => { try { lstatSync(file); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const sha = data => createHash('sha256').update(data).digest('hex');
const sourceTypes = new Set(['.astro', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.css']);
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
    if (cli && value.startsWith('@tools/')) return relativeSpecifier(to, resolve(scriptsRoot, value.slice(7)));
    if (cli && value.startsWith('@content/')) return relativeSpecifier(to, resolve(contentRoot, value.slice(9)));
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
        if (literal && !moduleLike && !(basename(from) === 'resolve-theme-paths.mjs' && source.includes('export function resolveThemePaths(')) && /^(?:\.\/)?src\/content(?:\/|$)/.test(value)) {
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
  for (const key of Object.keys(paths)) if (/^@(components|theme|theme-root|content|tools)\//.test(key)) delete paths[key];
  for (const [logical, target] of Object.entries(project.componentMap || {})) {
    const value = [portable(relative(themeRoot, resolve(components, target)))];
    paths['@components/' + logical] = value;
    if (/\.(?:astro|tsx?|jsx?|mjs)$/.test(logical)) paths['@components/' + logical.replace(/\.[^.]+$/, '')] = value;
  }
  paths['@components/*'] = [portable(relative(themeRoot, components)) + '/*'];
  paths['@theme/*'] = ['./src/*']; paths['@theme-root/*'] = ['./*'];
  paths['@content/*'] = [portable(relative(themeRoot, resolve(root, config.shared.content))) + '/*'];
  paths['@tools/*'] = [portable(relative(themeRoot, resolve(root, 'scripts'))) + '/*'];
  if (JSON.stringify(paths['*']) === JSON.stringify(['./node_modules/*'])) delete paths['*'];
  const parsed = ts.parseJsonConfigFileContent(data, ts.sys, themeRoot);
  const imports = new Set(['react/jsx-runtime', 'react/jsx-dev-runtime']);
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

/** Materialize a union of component sources; theme-specific context is supplied by aliases. */
export function shareThemeSources(root, config, id, record = () => {}, normalize = value => value) {
  const project = config.projects[id], themeRoot = resolve(root, project.path);
  const componentRoot = resolve(themeRoot, project.components || 'src/components');
  const sharedRoot = resolve(root, config.shared.components);
  const tsconfig = readTsconfig(themeRoot);
  const paths = tsconfig.compilerOptions?.paths || {};
  project.componentMap ||= {};
  mkdirSync(sharedRoot, { recursive: true });
  const byHash = new Map(sourceFiles(sharedRoot).map(file => [sha(readFileSync(file)), file]));
  if (present(componentRoot)) {
    const actual = realpathSync(componentRoot);
    if (!below(realpathSync(root), actual)) throw new Error(`组件目录越过工作区：${componentRoot}`);
    const originals = sourceFiles(actual);
    for (const source of originals) {
      const logical = portable(relative(actual, source));
      const logicalFrom = resolve(componentRoot, logical);
      let targetName = logical;
      if (Object.keys(config.projects).some(name => logical === name || logical.startsWith(name + '/'))) targetName = 'shared/' + logical;
      const preferred = resolve(sharedRoot, targetName);
      const before = readFileSync(source);
      const text = sourceTypes.has(extname(source)) ? rewriteThemeSource(normalize(before.toString(), source), { root, themeRoot, componentRoot, contentRoot: resolve(root, config.shared.content), from: logicalFrom, to: preferred, component: true, paths }) : undefined;
      const output = text === undefined ? before : Buffer.from(text);
      const identical = byHash.get(sha(output));
      let target = identical || preferred;
      if (present(target) && !readFileSync(target).equals(output)) {
        const extension = extname(target), stem = target.slice(0, -extension.length);
        target = stem + '.' + id + extension;
        if (present(target) && !readFileSync(target).equals(output)) target = stem + '.' + id + '.' + sha(output).slice(0, 8) + extension;
      }
      const reused = present(target);
      if (reused && !readFileSync(target).equals(output)) throw new Error(`公共组件文件名冲突：${target}`);
      if (!reused) { mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, output); }
      byHash.set(sha(output), target);
      project.componentMap[logical] = portable(relative(sharedRoot, target));
      record({ action: reused ? 'component-reused' : 'component-shared', project: id, kind: 'components', logical, originalSource: portable(relative(root, logicalFrom)), source: portable(relative(root, source)), target: portable(relative(root, target)), bytes: before.length, sha256: sha(output) });
    }
    if (lstatSync(componentRoot).isSymbolicLink()) unlinkSync(componentRoot);
    else rmSync(componentRoot, { recursive: true });
    const legacyContext = resolve(sharedRoot, id);
    if (below(legacyContext, actual)) {
      rmSync(actual, { recursive: true });
      // The old mirror contains links only. Refuse to remove unexpected real files.
      function removeMirrors(dir) {
        if (!existsSync(dir)) return;
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const path = resolve(dir, entry.name);
          if (entry.isSymbolicLink()) unlinkSync(path);
          else if (entry.isDirectory()) removeMirrors(path);
          else if (entry.name === '.DS_Store') unlinkSync(path);
          else throw new Error(`旧组件镜像中仍有未处理文件：${path}`);
        }
        rmdirSync(dir);
      }
      removeMirrors(legacyContext);
    }
  }
  // New files added directly to the union must also travel with a standalone export.
  const known = new Set(Object.keys(project.componentMap));
  const queue = [...sourceFiles(themeRoot, omitted), ...Object.values(project.componentMap).map(target => resolve(sharedRoot, target))];
  for (let i = 0; i < queue.length; i++) {
    const file = queue[i];
    if (!sourceTypes.has(extname(file))) continue;
    for (const match of readFileSync(file, 'utf8').matchAll(/["'`]@components\/([^"'`]+)["'`]/g)) {
      const name = match[1].split('?')[0];
      if (/[*{}$]/.test(name)) continue;
      const candidates = [name, ...['.astro', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.json'].map(ext => name + ext), ...['.ts', '.tsx', '.astro', '.js'].map(ext => name + '/index' + ext)];
      if (candidates.some(candidate => known.has(candidate))) continue;
      const target = candidates.find(candidate => below(sharedRoot, resolve(sharedRoot, candidate)) && existsSync(resolve(sharedRoot, candidate)) && lstatSync(resolve(sharedRoot, candidate)).isFile());
      if (!target) continue;
      project.componentMap[target] = target;
      known.add(target);
      queue.push(resolve(sharedRoot, target));
    }
  }
  for (const [logical, target] of Object.entries(project.componentMap)) {
    const file = resolve(sharedRoot, target);
    if (!sourceTypes.has(extname(file))) continue;
    const before = readFileSync(file, 'utf8');
    const after = rewriteThemeSource(normalize(before, file), { root, themeRoot, componentRoot, contentRoot: resolve(root, config.shared.content), from: resolve(componentRoot, logical), to: file, component: true, paths });
    if (after !== before) writeFileSync(file, after);
  }
  for (const file of sourceFiles(themeRoot, omitted).filter(file => sourceTypes.has(extname(file)) && !['scripts', 'cli', 'tools'].includes(portable(relative(themeRoot, file)).split('/')[0]))) {
    const before = readFileSync(file, 'utf8');
    const after = rewriteThemeSource(normalize(before, file), { root, themeRoot, componentRoot, contentRoot: resolve(root, config.shared.content), from: file, paths });
    if (after !== before) writeFileSync(file, after);
  }
  syncThemeAliases(root, config, id);
  return project.componentMap;
}
