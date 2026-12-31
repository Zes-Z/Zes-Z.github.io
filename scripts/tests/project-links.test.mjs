import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveProjectLink } from '../content/normalize-shared-content.ts';

const website = 'https://example.org/demo/';
const link = 'https://github.com/example/demo';
const repository = { link, linkLabel: 'GitHub' };

test('the website comes first even when the source is already linked in Markdown', () => {
  const entry = { data: { ...repository, website }, body: `[Source code](${link})` };
  for (const [lang, label] of Object.entries({ zh: '访问网站', en: 'Visit website', ja: 'サイトを見る' })) {
    assert.deepEqual(resolveProjectLink(entry, lang), { href: website, label });
  }
});

test('an absent or invalid website falls back to the configured link and label', () => {
  for (const website of [undefined, null, ' ', 'https://', 'javascript:void(0)']) {
    assert.deepEqual(resolveProjectLink({ data: { ...repository, website } }, 'zh'), { href: link, label: 'GitHub' });
  }
  assert.equal(resolveProjectLink({ data: {} }, 'zh'), undefined);
});

test('links explicitly written in the body are not rendered twice', () => {
  for (const data of [repository, { website }]) {
    const body = `[Project](${data.website ?? data.link})`;
    assert.equal(resolveProjectLink({ data, body }, 'en'), undefined);
  }
});
