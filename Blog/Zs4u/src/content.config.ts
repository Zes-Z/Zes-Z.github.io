import { contentDirectory } from '@tools/content/content-location.mjs';
import { astroProjectLoader } from '@tools/content/load-content.ts';

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

import { zs4uLoader } from './loaders/zs4u';


/**
 * Zs4u content collections
 *
 * posts:
 *   src/content/post/<slug>/{zh,en,ja}.md
 *
 *   顶层 lang.md = 正式文章
 *   子目录中的 lang.md = 外挂子文档，不进入归档等文章列表
 *
 * projects:
 *   src/content/project/<slug>/{zh,en,ja}.md
 *
 * pages:
 *   src/content/welcome-site/{zh,en,ja}.md
 *
 */

export const collections = {
  // ===================================================
  // Posts
  // ===================================================

  post: defineCollection({
    loader: zs4uLoader({
      base: contentDirectory("post"),
    }),

    schema: z.object({
      title: z.string(),

      category: z.string().min(1),

      tag: z.array(z.string()).default([]),

      description: z.string().optional(),

      pubDate: z.coerce.date().optional(),

      postImage: z.string().nullable().optional(),

      homepined: z.boolean().default(false),

      pinedOrder: z.number().default(0),

      draft: z.boolean().default(false),

      /**
       * Automatically determined by zs4uLoader:
       *
       * false = top-level article
       * true  = subpage
       */
      isSubpage: z.boolean().default(false),
    }),
  }),

  project: defineCollection({
    loader: astroProjectLoader(glob, { base: contentDirectory('project') }),
    schema: ({ image }) => z.object({
      title: z.string(),
      index: z.string(),
      summary: z.string(),
      date: z.string(),
      tags: z.array(z.string()),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      draft: z.boolean(),
      link: z.string().optional(),
      linkLabel: z.string().optional(),
    }),
  }),

  // ===================================================
  // Welcome Site
  // ===================================================

  pages: defineCollection({
    loader: zs4uLoader({
      base: contentDirectory("welcome-site"),
    }),

    schema: z.object({
      title: z.string().optional(),

      description: z.string().optional(),

      pubDate: z.coerce.date().optional(),
    }),
  }),
};
