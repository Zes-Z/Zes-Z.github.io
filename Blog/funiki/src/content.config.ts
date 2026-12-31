import { contentDirectory } from '@tools/content/content-location.mjs';
import { astroPostLoader, astroProjectLoader } from '@tools/content/load-content.ts';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Shared objects use Zs4u names. Optional presentation fields belong to funiki.
const project = defineCollection({
  loader: astroProjectLoader(glob, { base: contentDirectory('project') }),
  schema: ({ image }) => z.object({
    title: z.string(), subtitle: z.string().optional(), index: z.coerce.string().optional(),
    date: z.coerce.string().default(''), category: z.string().default(''),
    summary: z.string().default(''), cover: z.preprocess(value => typeof value === 'string' && value.trim() ? value.trim() : undefined, image().optional()),
    coverAlt: z.string().optional(), video: z.string().optional(),
    tags: z.array(z.string()).default([]), order: z.number().default(0),
    draft: z.boolean().default(false),
    website: z.string().nullish(),
    link: z.string().optional(), linkLabel: z.string().optional(),
  }),
});

const post = defineCollection({
  loader: astroPostLoader(glob, { base: contentDirectory('post') }),
  schema: ({ image }) => z.object({
    title: z.string(), pubDate: z.coerce.date().optional(),
    category: z.string().default('随笔'), tag: z.array(z.string()).default([]),
    description: z.string().optional(),
    postImage: z.preprocess(value => typeof value === 'string' && value.trim() ? value.trim() : undefined, image().optional()),
    coverAlt: z.string().optional(),
    order: z.number().default(0), draft: z.boolean().default(false),
    isSubpage: z.boolean().default(false),
  }),
});

export const collections = { project, post };
