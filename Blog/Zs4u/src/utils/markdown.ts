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

import { createMarkdownRenderer } from '@tools/content/markdown.ts';
export type { MarkdownHeading } from '@tools/content/markdown.ts';

export type { Image, Root } from 'mdast';

export interface MarkdownDependencies {
  unified: typeof unified;
  remarkParse: typeof remarkParse;
  remarkGfm: typeof remarkGfm;
  remarkMath: typeof remarkMath;
  remarkDirective: typeof remarkDirective;
  remarkDirectiveRehype: typeof remarkDirectiveRehype;
  remarkAlert: typeof remarkAlert;
  remarkDeflist: typeof remarkDeflist;
  remarkRehype: typeof remarkRehype;
  rehypeRaw: typeof rehypeRaw;
  rehypeKatex: typeof rehypeKatex;
  rehypeSlug: typeof rehypeSlug;
  rehypeShiki: typeof rehypeShiki;
  rehypeStringify: typeof rehypeStringify;
  visit: typeof visit;
  toString: typeof toString;
  toHtml: typeof toHtml;
  Slugger: typeof Slugger;
}

export const { renderMarkdown, markdownToText } = createMarkdownRenderer({
  unified,
  remarkParse,
  remarkGfm,
  remarkMath,
  remarkDirective,
  remarkDirectiveRehype,
  remarkAlert,
  remarkDeflist,
  remarkRehype,
  rehypeRaw,
  rehypeKatex,
  rehypeSlug,
  rehypeShiki,
  rehypeStringify,
  visit,
  toString,
  toHtml,
  Slugger,
});
