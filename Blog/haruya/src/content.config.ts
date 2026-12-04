import { contentDirectory } from '@tools/content/content-location.mjs';
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { astroPostLoader } from '@tools/content/load-content.ts';
import { contentImage } from '@tools/content/content-contract.ts';

const post = defineCollection({
  loader: astroPostLoader(glob, { base: contentDirectory('post') }),
  schema: ({ image }) => z.object({
    title: z.string(), pubDate: z.coerce.date(),
    description: z.string().default(''), category: z.string().default('随笔'),
    tag: z.array(z.string()).default([]),
    postImage: z.preprocess(contentImage, image().optional()),
    frame: z.enum(['stamp', 'camera', 'polaroid', 'ticket', 'folio']).catch('folio'),
    draft: z.boolean().default(false), isSubpage: z.boolean().default(false),
  }),
});
export const collections = { post };
