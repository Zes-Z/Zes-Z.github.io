import { contentDirectory } from '@tools/content/content-location.mjs';
import { astroProjectLoader, zs4uLoader } from '@tools/content/load-content.ts';

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';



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
 * recipes:
 *   src/content/recipe/<slug>/{zh,en,ja}.md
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

  recipe: defineCollection({
    loader: glob({
      base: contentDirectory('recipe'),
      pattern: '*/{zh,en,ja}.md',
      generateId: ({ entry }) => entry.replace(/\.md$/, ''),
    }),
    schema: ({ image }) => z.object({
      title: z.string().min(1),
      date: z.coerce.date(),
      category: z.string().min(1),
      description: z.string(),
      minutes: z.number().int().positive(),
      servings: z.number().int().positive().default(1),
      cover: image().optional(),
      storyTitle: z.string().optional(),
      ingredients: z.array(z.object({
        name: z.string().min(1),
        amount: z.union([z.number().positive(), z.string()]),
        unit: z.string().optional(),
      })),
      steps: z.array(z.object({
        title: z.string().min(1),
        text: z.string().min(1),
        image: image().optional(),
      })),
      note: z.string().optional(),
      draft: z.boolean().default(false),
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
      website: z.string().nullish(),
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
