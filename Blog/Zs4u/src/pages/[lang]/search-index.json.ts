import type { APIRoute } from 'astro';
import type { SearchIndexItem } from '../../types';
import { siteConfig } from '../../../SiteConfig';
import { t } from '../../i18n';
import { getPublishedPosts, slugOf } from '../../utils/posts';
import { getRecipes, recipeHref, recipeSlug } from '../../utils/recipes';
import { postHref } from '../../utils/paths';
import { markdownToText } from '../../utils/markdown';

export const prerender = true;

const formatDate = (date: Date) => `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;

export async function getStaticPaths() {
  const result: { params: { lang: string }; props: { items: SearchIndexItem[] } }[] = [];
  for (const lang of siteConfig.langs) {
    const [posts, recipes] = await Promise.all([getPublishedPosts(lang), getRecipes(lang)]);
    const items: SearchIndexItem[] = posts.map(post => ({
      title: post.data.title,
      description: post.data.description ?? '',
      category: post.data.category,
      tags: post.data.tag ?? [],
      date: formatDate(post.data.pubDate ?? new Date(0)),
      href: postHref(lang, slugOf(post, lang)),
      body: markdownToText(post.body ?? ''),
    }));
    for (const recipe of recipes) {
      const { title, description, category, date, ingredients, steps, note, storyTitle } = recipe.data;
      items.push({
        title,
        description,
        category: t(lang, 'nav.recipe'),
        tags: [category],
        date: formatDate(date),
        href: recipeHref(lang, recipeSlug(recipe)),
        body: [
          storyTitle,
          markdownToText(recipe.body ?? ''),
          ...ingredients.map(item => item.name),
          ...steps.map(step => `${step.title} ${step.text}`),
          note,
        ].filter(Boolean).join(' '),
      });
    }
    result.push({ params: { lang }, props: { items } });
  }
  return result;
}

export const GET: APIRoute<{ items: SearchIndexItem[] }> = ({ props }) =>
  new Response(JSON.stringify(props.items), {
    headers: { 'Content-Type': 'application/json' },
  });
