import type { Loader } from 'astro/loaders';
import { readFile, realpath, stat, glob as fsGlob } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isAbsolute, join, relative } from 'node:path';
import matter from 'gray-matter';
import { CONTENT_DEFAULTS, contentField, contentTags, contentImage, normalizeProjectData, postPin } from './content-contract.ts';
import { POST_PATTERN, describeProjectPath, describePostPath } from './resolve-content-paths.ts';

export function relativeContentPath(base: string, canonical: string, file: string): string | undefined {
  for (const root of [base, canonical]) {
    const rel = relative(root, file).replaceAll('\\', '/');
    if (rel && rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel)) return rel;
  }
}

/**
 * Parse one Zest Markdown file.
 *
 * - Normalize `tag` to string[]
 * - Use file creation time as the fallback for `pubDate`
 */
async function parseZestFile(
  content: string,
  filePath: string,
): Promise<{
  frontmatter: Record<string, unknown>;
  body: string;
}> {
  const parsed = matter(content);
  return { frontmatter: await normalizePostData(parsed.data ?? {}, filePath), body: parsed.content };
}

export async function normalizePostData(frontmatter: Record<string, unknown>, filePath: string) {

  const tag = contentTags(contentField(frontmatter, 'tag', 'tags'));

  let pubDate: Date | undefined;
  const rawDate = contentField(frontmatter, 'date', 'pubDate');

  if (rawDate instanceof Date) {
    pubDate = rawDate;
  } else if (typeof rawDate === 'string' && rawDate !== '') {
    const date = new Date(rawDate);

    if (!Number.isNaN(date.getTime())) {
      pubDate = date;
    }
  }

  if (!pubDate && filePath) {
    try {
      const info = await stat(filePath);
      pubDate = info.birthtime || info.ctime;
    } catch {
      // Let the schema handle the missing date.
    }
  }

  const pined = postPin(frontmatter);
  const image = contentImage(contentField(frontmatter, 'image', Object.hasOwn(frontmatter, 'postImage') ? 'postImage' : 'cover'));
  return {
    ...frontmatter,
    tag,
    date: pubDate,
    image,
    pined,
    pubDate,
    category: contentField(frontmatter, 'category', 'label') || CONTENT_DEFAULTS.category,
    postImage: image,
    description: contentField(frontmatter, 'description', 'excerpt') ?? undefined,
    draft: frontmatter.draft ?? CONTENT_DEFAULTS.draft,
    homepined: pined > 0,
    pinedOrder: pined,
  };
}

function postMetadata(data: Record<string, unknown>, source: string) {
  const { isSubpage, slug } = describePostPath(source);
  return {
    ...data,
    ...(isSubpage && !(typeof data.title === 'string' && data.title.trim()) ? { title: slug.split('/').at(-1) } : {}),
    isSubpage,
  };
}

/** Use a theme's own Astro version for native Markdown rendering and images. */
interface NativeContext {
  config: { root: URL };
  parseData<T extends Record<string, unknown>>(entry: { id: string; data: T; filePath?: string }): Promise<T>;
}

// Infer the native context so Astro 5 and Astro 7 keep their own loader types.
export function astroPostLoader<C extends NativeContext>(
  glob: (options: { pattern: string; base: string; generateId: (entry: { entry: string }) => string }) => { name: string; load(context: C): Promise<void> },
  options: { base: string },
): { name: string; load(context: C): Promise<void> } {
  const native = glob({
    base: options.base,
    pattern: POST_PATTERN,
    generateId: ({ entry }) => describePostPath(entry).id,
  });
  return {
    ...native,
    name: 'zesblog-astro-post-loader',
    async load(context) {
      const base = fileURLToPath(new URL(options.base, context.config.root));
      const canonical = await realpath(base);
      await native.load({
        ...context,
        async parseData<T extends Record<string, unknown>>({ id, data, filePath }: { id: string; data: T; filePath?: string }) {
          const source = filePath && relativeContentPath(base, canonical, filePath);
          const normalized = await normalizePostData(data, filePath ?? '');
          const enriched = { ...data, ...(source ? postMetadata(normalized, source) : normalized) };
          return context.parseData<T>({ id, data: enriched, filePath });
        },
      });
    },
  };
}

/** Shared project identity, normalization, and filling before a theme validates data. */
export function astroProjectLoader<C extends NativeContext>(
  glob: (options: { pattern: string; base: string; generateId: (entry: { entry: string }) => string }) => { name: string; load(context: C): Promise<void> },
  options: { base: string },
): { name: string; load(context: C): Promise<void> } {
  const native = glob({ base: options.base, pattern: POST_PATTERN, generateId: ({ entry }) => describeProjectPath(entry).id });
  return { ...native, name: 'zesblog-project-loader', async load(context) {
    await native.load({ ...context, async parseData<T extends Record<string, unknown>>({ id, data, filePath }: { id: string; data: T; filePath?: string }) { return context.parseData<T>({ id, data: { ...data, ...normalizeProjectData(data) }, filePath }); } });
  } };
}

/**
 * Custom content loader for Zest Markdown files.
 *
 * Structure:
 *
 *   src/content/post/<slug>/<lang>.md
 *   src/content/post/<slug>/<subdir>/<lang>.md
 *   src/content/post/<slug>/<subdir>/<subdir>/<lang>.md
 *
 * Entry IDs:
 *
 *   <lang>/<path>
 *
 * Examples:
 *
 *   hello-zest/en.md
 *   → en/hello-zest
 *
 *   电路学/一、基本电路观念/zh.md
 *   → zh/电路学/一、基本电路观念
 *
 * `isSubpage` is automatically set to:
 *
 *   false → top-level Markdown
 *   true  → Markdown inside a subdirectory
 */
export function zestLoader(options: { base: string }): Loader {
  return {
    name: 'zest-loader',

    load: async ({
      config,
      store,
      parseData,
      generateDigest,
      watcher,
    }) => {
      const baseDir = fileURLToPath(
        new URL(options.base, config.root),
      );

      const rootDir = fileURLToPath(config.root);
      const stale = new Set(store.keys());

      const relToRoot = (absPath: string) =>
        relative(rootDir, absPath).replaceAll('\\', '/');

      /**
       * Convert:
       *
       *   <path>/<lang>.md
       *
       * into:
       *
       *   <lang>/<path>
       */
      const idOf = (rel: string) => describePostPath(rel).id;

      /**
       * Synchronize one Markdown file.
       */
      const syncFile = async (relFile: string) => {
        if (!/\.md$/i.test(relFile)) return;

        const normalizedRelFile = relFile.replaceAll('\\', '/');

        const absPath = join(
          baseDir,
          ...normalizedRelFile.split('/'),
        );

        const contents = await readFile(absPath, 'utf8');
        const fileRel = relToRoot(absPath);

        const { frontmatter, body } = await parseZestFile(
          contents,
          absPath,
        );

        const id = idOf(normalizedRelFile);

        stale.delete(id);

        const data = await parseData<Record<string, unknown>>({
          id,
          data: postMetadata(frontmatter, normalizedRelFile),
          filePath: fileRel,
        });

        store.set({
          id,
          data,
          body,
          filePath: fileRel,
          digest: generateDigest(contents),
        });
      };

      /**
       * Find all Markdown files, including subpages.
       */
      const files: string[] = [];

      for await (const file of fsGlob(POST_PATTERN, {
        cwd: baseDir,
      })) {
        files.push(String(file));
      }

      await Promise.all(
        files.map((file) =>
          syncFile(file.replaceAll('\\', '/')),
        ),
      );

      // Remove deleted or renamed entries.
      stale.forEach((id) => store.delete(id));

      if (!watcher) return;

      /**
       * Watch the content directory.
       */
      const canonical = await realpath(baseDir);
      watcher.add(canonical);
      for (const event of ['change', 'add'] as const) watcher.on(event, (path: string) => {
        const rel = relativeContentPath(baseDir, canonical, path);
        if (rel) void syncFile(rel).catch(error => console.error('[content]', error));
      });

      watcher.on('unlink', (deletedPath: string) => {
        const relPath = relativeContentPath(baseDir, canonical, deletedPath);
        if (!relPath || !/\.md$/i.test(relPath)) return;

        const id = idOf(relPath);

        if (id) {
          store.delete(id);
        }
      });
    },
  };
}
