import { contentDirectory } from '@tools/content/content-location.mjs';
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { astroPostLoader } from "@tools/content/load-content.ts";
const post = defineCollection({
  // Shared recursive discovery; this theme keeps Astro's native Markdown renderer.
  loader: astroPostLoader(glob, { base: contentDirectory("post") }),
  schema: ({ image }) => z.preprocess((value) => {
    const data = value as Record<string, unknown>;
    return { ...data, date: data.date ?? data.pubDate ?? '1970-01-01' };
  }, z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string().default(''),
    label: z.string().optional(),
    cover: image().optional(),
    frame: z.enum(['stamp','camera','polaroid','ticket','folio']).default('folio'),
    draft: z.boolean().default(false),
    isSubpage: z.boolean().default(false),
  })),
});
export const collections = { post };
