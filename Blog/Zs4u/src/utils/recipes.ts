import { getCollection, type CollectionEntry } from 'astro:content';
import type { Language } from '../types';
import { withBase } from './paths';

export type Recipe = CollectionEntry<'recipe'>;

export function recipeSlug(entry: Recipe) {
  return entry.id.split('/')[0];
}

export function recipeHref(lang: Language, slug: string) {
  return withBase(`/${lang}/recipe/${encodeURIComponent(slug)}`);
}

export function recipeIndex(lang: Language, category?: string) {
  const path = withBase(`/${lang}/recipe`);
  return category ? `${path}?category=${encodeURIComponent(category)}` : path;
}

export async function getRecipes(lang: Language) {
  const recipes = await getCollection('recipe', entry =>
    !entry.data.draft && entry.id.endsWith(`/${lang}`));
  return recipes.sort((a, b) =>
    b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id, lang));
}
