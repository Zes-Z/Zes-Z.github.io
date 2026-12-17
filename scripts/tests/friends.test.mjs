import assert from 'node:assert/strict';
import test from 'node:test';
import { friendGroups } from '../content/friends.ts';

test('friend list preserves order and resolves names and descriptions in the current language', () => {
  const entries = [
    {
      name: { zh: '阿岚', en: 'Lan', ja: 'ラン' },
      desc: { zh: '中文简介', en: 'English introduction', ja: '日本語の紹介' },
      avatar: '/avatar/lan.jpg',
      link: 'https://example.com/',
    },
    { name: 'Mei', desc: 'Site update', link: '' },
    { name: 'Hidden', draft: true },
  ];
  const headings = { zh: '朋友，常联系', en: 'Friend forever', ja: '友達、一期一会' };
  for (const lang of Object.keys(headings)) {
    const [{ name, items }] = friendGroups(entries, lang, headings[lang]);
    assert.equal(name, headings[lang]);
    assert.deepEqual(items.map(friend => friend.id), ['friend-0', 'friend-1']);
    assert.deepEqual(items.map(friend => friend.name), [entries[0].name[lang], 'Mei']);
    assert.deepEqual(items.map(friend => friend.description), [entries[0].desc[lang], 'Site update']);
    assert.deepEqual(items.map(friend => friend.link), ['https://example.com/', '']);
    assert.equal(items[0].avatar, '/avatar/lan.jpg');
  }
});

test('legacy groups retain their localized heading and detail text', () => {
  const groups = friendGroups({
    title: ['朋友', 'Friends', '友達'],
    items: {
      old_friend: {
        description: { cn: '早期简介', eng: 'Original description' },
        url: 'https://example.com/',
        story: { en: 'We met while writing a blog.' },
      },
      unfinished: { name: 'Haru', link: 'https:example.com' },
      empty: { name: 'Aya', link: 'javascript:void(0)' },
    },
  }, 'en');
  const [{ name, items }] = groups;
  assert.equal(name, 'Friends');
  assert.deepEqual(items[0], {
    id: 'old_friend',
    name: 'old friend',
    description: 'Original description',
    avatar: '',
    link: 'https://example.com/',
    about: 'Original description',
    story: 'We met while writing a blog.',
  });
  assert.deepEqual(items.slice(1).map(friend => friend.link), ['', '']);
  assert.deepEqual(friendGroups([]), []);
});
