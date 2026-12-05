import { contentDirectory } from '../scripts/_workspace/content/content-location.mjs';
import { astroPostLoader } from '../scripts/_workspace/content/load-content.ts';
import { astroProjectLoader } from '../scripts/_workspace/content/load-content.ts';
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Shared objects use Zes4U names. Optional presentation fields belong to funiki.
const project = defineCollection({
  loader: astroProjectLoader(glob, { base: contentDirectory('project') }),
  schema: ({ image }) => z.object({
    title: z.string(), subtitle: z.string().optional(), index: z.coerce.string().optional(),
    year: z.coerce.string().default(''), role: z.string().default(''),
    summary: z.string().default(''), cover: z.preprocess(value => typeof value === 'string' && value.trim() ? value.trim() : undefined, image().optional()),
    coverAlt: z.string().optional(), video: z.string().optional(),
    tags: z.array(z.string()).default([]), order: z.number().default(0),
    draft: z.boolean().default(false),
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
    frame: z.enum(['stamp', 'deckle', 'hairline']).catch('hairline'),
    order: z.number().default(0), draft: z.boolean().default(false),
    isSubpage: z.boolean().default(false),
  }),
});

export const collections = { project, post };
