import test from 'node:test';
import assert from 'node:assert/strict';
import { friendGroups } from './content/friends.ts';

test('友链共用分组、多语言字段与原有顺序，支持旧 cn/eng 键', () => {
  const data = [{ name: { cn: '朋友', eng: 'Friends', ja: '友達' }, desc: { cn: '常联系' }, items: [{ name: 'A', desc: { zh: '中文', en: 'English', ja: '日本語' }, link: 'https://example.com/a' }, { name: 'B', link: 'https://example.com/b' }] }];
  assert.equal(friendGroups(data, 'zh')[0].name, '朋友');
  assert.equal(friendGroups(data, 'en')[0].name, 'Friends');
  assert.equal(friendGroups(data, 'ja')[0].items[0].description, '日本語');
  assert.equal(friendGroups(data, 'en')[0].description, '常联系');
  assert.deepEqual(friendGroups(data)[0].items.map(x => x.name), ['A', 'B']);
  assert.equal(data[0].items[0].desc.en, 'English');
});

test('普通友链列表与分组都支持草稿和空状态，不输出无效外链', () => {
  const friend = { name: 'A', link: 'https://example.com' };
  const data = [friend, { ...friend, draft: true }, { ...friend, link: 'javascript:alert(1)' }, { ...friend, link: '/relative' }, { name: '', link: 'https://example.com' }, { name: 'Hidden', draft: true, items: [friend] }];
  assert.deepEqual(friendGroups(data)[0].items, [{ name: 'A', description: '', link: 'https://example.com' }]);
  assert.deepEqual(friendGroups([]), []);
  assert.deepEqual(friendGroups([{ name: 'Empty', items: [] }]), []);
  assert.throws(() => friendGroups({}), /friend.json/);
});
