import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { contentDirectory } from '@tools/content/content-location.mjs';
import { astroProjectLoader } from '@tools/content/load-content.ts';

const entries = z.array(z.object({
  label: z.string(),
  title: z.string().min(1),
  description: z.string().optional(),
  link: z.string().regex(/^https?:\/\//).optional(),
}));

export const collections = {
  academic: defineCollection({
    loader: glob({ base: contentDirectory('academic'), pattern: '*.json' }),
    schema: z.object({
      profile: z.object({
        name: z.string(),
        affiliation: z.string(),
        bio: z.string(),
      }),
      timeline: entries,
      research: entries,
      publications: entries,
      courses: entries.optional(),
      skills: entries,
    }),
  }),
  project: defineCollection({
    loader: astroProjectLoader(glob, { base: contentDirectory('project') }),
    schema: ({ image }) => z.object({
      index: z.string(),
      title: z.string(),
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
};
