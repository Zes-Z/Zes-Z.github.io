import assert from 'node:assert/strict';
import test from 'node:test';
import { ALBUM_CONTENT_ROOT, PORTFOLIO_FILE, albumMetadataGroups, createAlbumReader } from '../content/album.ts';
import { createAlbumListing, portfolioFolders } from '../content/album-listing.ts';

function listing(records, descriptions = {}, lang = 'zh') {
  const indexes = {}, assets = {}, documents = {};
  for (const [folder, items] of Object.entries(records)) {
    const prefix = ALBUM_CONTENT_ROOT + (folder ? folder + '/' : '');
    indexes[prefix + 'mediameta.json'] = items;
    for (const file of Object.keys(items)) assets[prefix + file] = prefix + file;
  }
  for (const [folder, yaml] of Object.entries(descriptions)) {
    documents[ALBUM_CONTENT_ROOT + folder + '/' + PORTFOLIO_FILE] = '---\n' + yaml + '\n---\n';
  }
  const folders = portfolioFolders(documents, lang);
  const reader = createAlbumReader({ assets, images: {}, href: path => path });
  const media = reader.entries(lang, albumMetadataGroups(indexes), folder => folders.get(folder)?.category ?? '');
  return createAlbumListing(media, folders, lang);
}

test('all lists individual files exactly once and only declared folders contribute covers', () => {
  const result = listing({
    '': { 'solo.jpg': {} },
    plain: { 'outside.jpg': {} },
    trip: { 'a.jpg': {}, 'b.jpg': {}, 'hidden.jpg': { draft: true } },
    'trip/day.2': { 'c.jpg': {} },
    private: { 'd.jpg': {} },
    empty: {},
  }, {
    trip: 'heroImage: b.jpg', 'trip/day.2': 'heroImage: missing.jpg',
    private: 'draft: true', empty: 'title: Empty',
  });
  const all = result.cards.filter(card => card.inAll).map(card => card.item);
  assert.deepEqual(all, result.entries);
  assert.deepEqual(all.map(item => item.file), ['solo.jpg', 'plain/outside.jpg', 'trip/a.jpg', 'trip/b.jpg', 'trip/day.2/c.jpg', 'private/d.jpg']);
  assert.deepEqual(result.portfolios.map(item => [item.coverFile, item.count]), [['trip/b.jpg', 2], ['trip/day.2/c.jpg', 1]]);
  assert.deepEqual(result.cards.filter(card => !card.inAll).map(card => card.item), result.portfolios);
  assert.equal(result.counts[0][1], 2);
  assert.deepEqual(listing({ plain: { 'a.jpg': {} } }).counts, []);
});

test('same-name filters and similar folder paths keep separate routes and counts', () => {
  const result = listing({
    'a/b': { 'same.jpg': { category: 'Portfolio' }, 'sky.jpg': { category: 'Sky' } },
    'a-b': { 'same.jpg': { category: 'portfolio' }, 'cloud.jpg': { category: ' sky ' } },
    '': { 'night.jpg': { category: 'night / sky' }, 'day.jpg': { category: 'night-sky' } },
  }, { 'a/b': 'title: Trip', 'a-b': 'title: Trip' });
  for (const items of [result.entries, result.portfolios]) {
    assert.equal(new Set(items.map(item => item.id)).size, items.length);
  }
  assert.equal(result.counts.length, 5);
  assert.equal(new Set(result.counts.map(([key]) => key)).size, 5);
  for (const [key, count] of result.counts) {
    const matches = result.cards.filter(card => card.filter === key);
    assert.equal(matches.length, count);
    assert.ok(matches.every(card => card.inAll === (key !== result.portfolios[0].type)));
  }
  assert.notEqual(result.categoryKeys.get('portfolio'), result.portfolios[0].type);
});
