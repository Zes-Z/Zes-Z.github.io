import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

import remarkDirective from 'remark-directive';
import remarkDirectiveRehype from 'remark-directive-rehype';

import { remarkAlert } from 'remark-github-blockquote-alert';
import 'remark-github-blockquote-alert/alert.css';

import remarkDeflist from 'remark-deflist';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import rehypeSlug from 'rehype-slug';
import rehypeShiki from '@shikijs/rehype';
import rehypeStringify from 'rehype-stringify';

import { visit } from 'unist-util-visit';
import { toString } from 'mdast-util-to-string';
import { toHtml } from 'hast-util-to-html';
import Slugger from 'github-slugger';

import type { Image, Root } from 'mdast';

/* =========================================================
 * Types
 * ========================================================= */

export interface MarkdownHeading {
  depth: number;
  slug: string;
  text: string;

  /**
   * Final rendered HTML of the heading content.
   *
   * This is generated after rehypeKatex, so mathematical
   * expressions can be rendered correctly inside the TOC.
   */
  html?: string;
}

interface MarkdownResult {
  html: string;
  headings: MarkdownHeading[];
}

interface ResolvedMarkdownImage {
  src: string;
  original: string;
  openLabel: string;
  width?: number;
  height?: number;
}

interface RenderOptions {
  /** Resolve embedded portfolio images, videos and video posters after raw HTML is parsed. */
  resolveMedia?: (url: string) => {
    src: string;
    kind?: string;
    width?: number;
    height?: number;
  } | undefined;
  /**
   * Resolve relative image references.
   *
   * Example:
   *
   *   ./cover.png
   */
  resolveImage?: (
    url: string,
  ) => Promise<ResolvedMarkdownImage | undefined>;

  resolveLink?: (
    url: string,
  ) => string | undefined;
}

function rehypeResolveMedia(resolveMedia?: RenderOptions['resolveMedia']) {
  return (tree: any) => {
    if (!resolveMedia) return;
    visit(tree, 'element', (node: any) => {
      if (!['img', 'video', 'source'].includes(node.tagName)) return;
      const properties = node.properties ??= {};
      for (const key of node.tagName === 'video' ? ['src', 'poster'] : ['src']) {
        const ref = properties[key];
        if (typeof ref !== 'string' || /^(?:[a-z][\w+.-]*:|\/|#)/i.test(ref)) continue;
        const media = resolveMedia(ref);
        if (!media) continue;
        properties[key] = media.src;
        if (key === 'src' && node.tagName === 'img' && media.kind === 'video') {
          node.tagName = 'video';
          properties.controls = true;
          properties.playsInline = true;
          properties.preload = 'metadata';
          if (properties.alt) properties.ariaLabel = properties.alt;
          delete properties.alt;
        } else if (node.tagName === 'img') {
          properties.width = media.width;
          properties.height = media.height;
          properties.loading = 'lazy';
          properties.decoding = 'async';
        }
      }
    });
  };
}

/* =========================================================
 * Image resolver
 * ========================================================= */

/**
 * Resolve relative image URLs inside a post body.
 *
 * Absolute URLs, root-absolute paths, anchors and data URIs
 * are left untouched.
 */
function remarkResolveImages(
  resolveImage?: (
    url: string,
  ) => Promise<ResolvedMarkdownImage | undefined>,
) {
  return async (tree: Root) => {
    if (!resolveImage) return;

    const images: Image[] = [];

    visit(tree, 'image', (node) => {
      const url = node.url ?? '';

      if (
        !/^(https?:|\/|#|data:|mailto:)/.test(url)
      ) {
        images.push(node);
      }
    });

    await Promise.all(
      images.map(async (node) => {
        const resolved =
          await resolveImage(node.url);

        if (resolved) {
          node.url = resolved.src;
          node.data ??= {};
          node.data.hProperties = {
            ...node.data.hProperties,
            dataPostOriginal: resolved.original,
            dataFallback: resolved.original,
            role: 'button',
            tabIndex: 0,
            ariaLabel: node.alt ? `${resolved.openLabel}: ${node.alt}` : resolved.openLabel,
            loading: 'lazy',
            decoding: 'async',
            width: resolved.width,
            height: resolved.height,
          };
        }
      }),
    );
  };
}

/* =========================================================
 * Markdown link resolver
 * ========================================================= */

function remarkResolveLinks(
  resolveLink?: (
    url: string,
  ) => string | undefined,
) {
  return (tree: Root) => {
    if (!resolveLink) return;

    visit(tree, 'link', (node) => {
      const url = node.url ?? '';

      /*
       * Leave external and absolute links untouched.
       *
       * Examples:
       *
       *   https://example.com
       *   http://example.com
       *   mailto:test@example.com
       *   #section
       *   /zh/about
       *   data:...
       */
      if (
        /^(https?:|mailto:|#|\/|data:)/.test(url)
      ) {
        return;
      }

      const resolved = resolveLink(url);

      if (resolved) {
        node.url = resolved;
      }
    });
  };
}

/* =========================================================
 * Collect headings from Markdown AST
 * ========================================================= */

/**
 * Collect h2-h4 headings for the table of contents.
 *
 * This runs in the MDAST stage.
 *
 * At this point mathematical expressions are still represented
 * as mdast math nodes. Therefore:
 *
 *   text  -> plain textual representation
 *   html  -> generated later in the HAST stage
 *
 * Keeping these two stages separate prevents the TOC from
 * mixing Markdown/LaTeX source with rendered HTML.
 */
function remarkCollectHeadings() {
  return (
    tree: Root,
    file: { data: Record<string, unknown> },
  ) => {
    const slugger = new Slugger();

    const headings: MarkdownHeading[] = [];

    visit(tree, 'heading', (node) => {
      if (
        node.depth < 2 ||
        node.depth > 4
      ) {
        return;
      }

      /*
       * mdast-util-to-string gives us a stable plain-text
       * representation of the heading.
       *
       * This value is used for the heading metadata and
       * slug generation.
       */
      const text = toString(node);

      headings.push({
        depth: node.depth,
        slug: slugger.slug(text),
        text,
      });
    });

    file.data.headings = headings;
  };
}

/* =========================================================
 * Collect final rendered heading HTML
 * ========================================================= */

/**
 * Collect the final HTML of h2-h4 headings after:
 *
 *   remarkRehype
 *   rehypeRaw
 *   rehypeKatex
 *   rehypeSlug
 *
 * have already run.
 *
 * This is the important part for the TOC:
 *
 * Markdown:
 *
 *   ### 求 $V_{oc}$
 *
 * becomes something like:
 *
 *   求 <span class="katex">...</span>
 *
 * instead of the raw LaTeX source:
 *
 *   求 V_{oc}
 */
function rehypeCollectHeadings() {

  function removeLinks(node: any): any {
    if (!node) return node;

    /*
     * If this node is an <a>, remove the <a> itself
     * but keep its children.
     */
    if (
      node.type === 'element' &&
      node.tagName === 'a'
    ) {
      return (node.children ?? [])
        .map(removeLinks)
        .flat();
    }

    /*
     * Recursively process child nodes.
     */
    if (Array.isArray(node.children)) {
      return {
        ...node,

        children: node.children
          .map(removeLinks)
          .flat(),
      };
    }

    return node;
  }

  return (
    tree: any,
    file: { data: Record<string, unknown> },
  ) => {
    const headings =
      (file.data.headings ?? []) as MarkdownHeading[];

    if (headings.length === 0) {
      return;
    }

    let headingIndex = 0;

    visit(tree, 'element', (node: any) => {
      if (
        node.tagName !== 'h2' &&
        node.tagName !== 'h3' &&
        node.tagName !== 'h4'
      ) {
        return;
      }

      const heading =
        headings[headingIndex];

      if (!heading) {
        return;
      }

      /*
       * =====================================================
       * IMPORTANT:
       *
       * Do NOT generate the slug again here.
       *
       * rehypeSlug has already generated the actual ID of
       * the heading in the final HAST tree.
       *
       * We directly use that ID for the TOC.
       *
       * This guarantees:
       *
       *   TOC href
       *       ↓
       *   actual heading id
       *
       * are exactly the same.
       * =====================================================
       */
      const actualId =
        node.properties?.id;

      if (
        typeof actualId === 'string' &&
        actualId.length > 0
      ) {
        heading.slug = actualId;
      }

      /*
       * Remove only Markdown links.
       *
       * Keep KaTeX and every other inline element.
       */
      const children =
        (node.children ?? [])
          .map(removeLinks)
          .flat();

      heading.html = children
        .map((child: any) =>
          toHtml(child),
        )
        .join('');

      headingIndex += 1;
    });
  };
}

/* =========================================================
 * Code block metadata
 * ========================================================= */

function remarkCodeMeta() {
  return (tree: Root) => {
    visit(tree, 'code', (node) => {
      const meta = node.meta ?? '';

      const match =
        /title\s*=\s*["']([^"']+)["']/.exec(
          meta,
        );

      if (!match) {
        return;
      }

      node.data ??= {};
      node.data.hProperties ??= {};

      node.data.hProperties.dataFilename =
        match[1];
    });
  };
}

/* =========================================================
 * Fuwari-style directives
 * ========================================================= */

/**
 * Mark only an explicit directive label (`:::type[Title]`) as the
 * directive title. Untitled directives keep their first paragraph
 * as ordinary content.
 */
function remarkDirectiveTitles() {
  return (tree: Root) => {
    visit(tree, 'containerDirective', (node: any) => {
      const first = node.children?.[0];

      if (
        !first ||
        first.type !== 'paragraph' ||
        first.data?.directiveLabel !== true
      ) {
        return;
      }

      first.data ??= {};
      first.data.hName = 'div';
      first.data.hProperties = {
        className: ['directive-title'],
      };
    });
  };
}

/**
 * Convert directive elements generated by remark-directive-rehype into
 * the existing `.directive directive-*` CSS structure.
 *
 * The Markdown parser itself is still handled entirely by
 * remark-directive; this is only the final HTML/CSS class adaptation.
 */
function rehypeNormalizeDirectives() {
  const types = [
    'note',
    'tip',
    'vital',
    'warning',
    'caution',
    'defi',
    'theorem',
    'lemma',
    'proof',
    'example',
    'formula',
    'question',
    'remark',
  ];

  return (tree: any) => {
    visit(tree, 'element', (node: any) => {
      if (!types.includes(node.tagName)) {
        return;
      }

      const name = node.tagName;

      node.tagName = 'div';
      node.properties = {
        ...(node.properties ?? {}),
        className: [
          'directive',
          `directive-${name}`,
        ],
      };
    });
  };
}

/* =========================================================
 * Code blocks
 * ========================================================= */

function rehypeCodeBlocks() {
  return (tree: any) => {
    function walk(parent: any) {
      const children =
        parent?.children ?? [];

      for (
        let i = 0;
        i < children.length;
        i++
      ) {
        const node =
          children[i];

        if (
          !node ||
          node.type !== 'element'
        ) {
          continue;
        }

        if (
          node.tagName === 'pre' &&
          node.children?.[0]?.tagName ===
            'code'
        ) {
          children[i] =
            wrapCodeBlock(node);
        } else if (
          node.children
        ) {
          walk(node);
        }
      }
    }

    walk(tree);
  };

  function wrapCodeBlock(
    pre: any,
  ): any {
    const code =
      pre.children[0];

    const classNames =
      Array.isArray(
        code.properties?.className,
      )
        ? code.properties.className
        : [];

    const language =
      classNames
        .map(String)
        .find((name: string) =>
          name.startsWith(
            'language-',
          ),
        )
        ?.slice(
          'language-'.length,
        ) ?? '';

    const filename =
      typeof code.properties
        ?.dataFilename === 'string'
        ? code.properties
            .dataFilename
        : '';

    const copyButton = {
      type: 'element',

      tagName: 'button',

      properties: {
        className: [
          'code-block-copy',
        ],

        type: 'button',

        'data-copy-code': '',

        'aria-label':
          'Copy code',

        title:
          'Copy code',
      },

      children: [
        {
          type: 'text',
          value: '⧉',
        },
      ],
    };

    if (
      language ||
      filename
    ) {
      const bar = {
        type: 'element',

        tagName: 'div',

        properties: {
          className: [
            'code-block-bar',
          ],
        },

        children: [] as any[],
      };

      if (language) {
        bar.children.push({
          type: 'element',

          tagName: 'span',

          properties: {
            className: [
              'code-block-lang',
            ],
          },

          children: [
            {
              type: 'text',

              value: language,
            },
          ],
        });
      }

      if (filename) {
        bar.children.push({
          type: 'element',

          tagName: 'span',

          properties: {
            className: [
              'code-block-filename',
            ],
          },

          children: [
            {
              type: 'text',

              value: filename,
            },
          ],
        });
      }

      bar.children.push({
        type: 'element',

        tagName: 'span',

        properties: {
          className: [
            'code-block-spacer',
          ],
        },

        children: [],
      });

      bar.children.push(
        copyButton,
      );

      return {
        type: 'element',

        tagName: 'div',

        properties: {
          className: [
            'code-block',
          ],
        },

        children: [
          bar,
          pre,
        ],
      };
    }

    copyButton.properties.className = [
'code-block-copy--float',
];

return {
type: 'element',

tagName: 'div',

properties: {
  className: [
    'code-block',
  ],
},

children: [
  pre,
  copyButton,
],

};
  }
}

/* =========================================================
 * Markdown renderer
 * ========================================================= */

export async function renderMarkdown(
  md: string,
  options: RenderOptions = {},
): Promise<MarkdownResult> {
  const processor =
    unified()

      /* -----------------------------------------------------
       * Markdown parser
       * ----------------------------------------------------- */

      .use(remarkParse)

      .use(remarkGfm)

      .use(remarkMath)

      .use(remarkDirective)

      .use(remarkDirectiveTitles)

      /*
       * Definition lists.
       */
      .use(remarkDeflist)

      /*
       * Resolve relative images.
       */
      .use(
        remarkResolveImages,
        options.resolveImage,
      )

      /*
       * Resolve relative Markdown links.
       *
       * This must happen while the tree is still mdast.
       */
      .use(
        remarkResolveLinks,
        options.resolveLink,
      )

      /*
       * Collect headings.
       *
       * This happens before Markdown -> HTML conversion so that
       * the original heading text remains available for stable
       * slug generation.
       */
      .use(
        remarkCollectHeadings,
      )

      /*
       * Read code block metadata.
       */
      .use(remarkCodeMeta)

      /*
       * GitHub-style alerts:
       *
       *   > [!TIP]
       *   > 正文
       *
       * These remain GitHub alerts.
       *
       * They are NOT converted into ::: directives.
       */
      .use(remarkAlert, {
        legacyTitle: true,
      })

      /*
       * Convert ::: directives from mdast
       * into HAST elements.
       */
      .use(remarkDirectiveRehype)

      /*
       * Convert normal Markdown AST into HAST.
       */
      .use(
        remarkRehype,
        {
          allowDangerousHtml: true,
        },
      )

      /*
       * Raw HTML.
       */
      .use(rehypeRaw)
      .use(rehypeResolveMedia, options.resolveMedia)

      /*
       * Math.
       *
       * This must run before rehypeCollectHeadings so that
       * heading.html contains the final KaTeX markup.
       */
      .use(rehypeKatex)

      /*
       * Heading IDs.
       */
      .use(rehypeSlug)

      /*
       * Collect the final rendered HTML of h2-h4 headings.
       *
       * At this point:
       *
       *   $V_{oc}$
       *
       * has already been converted into KaTeX HTML.
       */
      .use(rehypeCollectHeadings)

      /*
       * Convert directive elements into the CSS classes used by Zest.
       *
       * Titles have already been marked in the mdast stage, so an
       * untitled directive's first paragraph is never mistaken for a title.
       */
      .use(rehypeNormalizeDirectives)

      /*
       * Code blocks.
       */
      .use(rehypeCodeBlocks)

      /*
       * Syntax highlighting.
       */
      .use(
        rehypeShiki,
        {
          themes: {
            light:
              'github-light',

            dark:
              'github-dark',
          },

          defaultColor: false,
        },
      )

      /*
       * HAST -> HTML.
       */
      .use(
        rehypeStringify,
        {
          allowDangerousHtml: true,
        },
      );

  const file =
    await processor.process(md);

  return {
    html: String(file),

    headings:
      (file.data.headings ??
        []) as MarkdownHeading[],
  };
}

/* =========================================================
 * Markdown -> plain text
 * ========================================================= */

export function markdownToText(
  md: string,
): string {
  return md
    .replace(
      /```[\s\S]*?```/g,
      ' ',
    )

    .replace(
      /`([^`]+)`/g,
      '$1',
    )

    .replace(
      /<[^>]+>/g,
      ' ',
    )

    .replace(
      /!\[([^\]]*)\]\([^)]*\)/g,
      '$1',
    )

    .replace(
      /\[([^\]]+)\]\([^)]*\)/g,
      '$1',
    )

    .replace(
      /^#{1,6}\s+/gm,
      '',
    )

    .replace(
      /^\s*([-*_])\s*(\1\s*){2,}$/gm,
      ' ',
    )

    .replace(
      /^\s*\|?[\s:|-]+\|?\s*$/gm,
      ' ',
    )

    .replace(
      /[*_~>|]+/g,
      ' ',
    )

    .replace(
      /\$\$([\s\S]*?)\$\$/g,
      '$1',
    )

    .replace(
      /\$([^$\n]+?)\$/g,
      '$1',
    )

    .replace(
      /\s+/g,
      ' ',
    )

    .trim();
}
