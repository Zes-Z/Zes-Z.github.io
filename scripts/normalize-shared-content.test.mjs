import test from 'node:test';
import assert from 'node:assert/strict';
import { contentField, normalizeProjectData, CONTENT_DEFAULTS } from './content/content-contract.ts';
import { normalizeAlbumIndex, compareProjectOrder, resolveProjectCover } from './content/normalize-shared-content.ts';

test('Zes4U 文件名索引保留稳定身份、日期和中文说明，并过滤草稿', () => {
  const original = { 'IMG.JPG': { title: ['海边', 'Sea'], date: '2026-01-02', type: 'photo' }, 'hidden.jpg': { draft: true } };
  const before = JSON.stringify(original);
  const [entry] = normalizeAlbumIndex(before);
  assert.equal(entry.id, 'IMG.JPG');
  assert.equal(entry.image, 'IMG.JPG');
  assert.equal(entry.caption, '海边');
  assert.equal(entry.taken, '2026-01-02');
  assert.equal(JSON.stringify(original), before);
});

test('旧 src 列表和 funiki image 列表可在读取时适配，id 不依赖排序', () => {
  const old = { src: './photo.svg', type: 'image' };
  const native = { id: 'life-01', image: 'photos/life.jpg', type: 'photo' };
  const a = normalizeAlbumIndex(JSON.stringify([old, native]));
  const b = normalizeAlbumIndex(JSON.stringify([native, old]));
  assert.equal(a[0].id, b[1].id);
  assert.equal(a[0].image, 'photo.svg');
  assert.equal(a[0].type, 'photo');
  assert.equal(a[1].id, 'life-01');
});

test('视频和 Live Photo 的封面与播放源分别保留', () => {
  const [video, live] = normalizeAlbumIndex(JSON.stringify({ 'clip.mp4': { type: 'video', poster: 'poster.jpg' }, 'photo.jpg': { video: 'live.mov' } }));
  assert.equal(video.video, 'clip.mp4');
  assert.equal(video.image, 'poster.jpg');
  assert.equal(live.type, 'live');
  assert.equal(live.video, 'live.mov');
});


test('公共 project 按 index 数值排序，兼容旧 order', () => {
  const rows = [{ index: '10', order: 0 }, { index: '04', order: 9 }, { index: '01', order: 8 }];
  assert.deepEqual(rows.sort(compareProjectOrder).map(x => x.index), ['01', '04', '10']);
  assert.ok(compareProjectOrder({ order: 1 }, { order: 2 }) < 0);
});

test('项目封面保留显式配置，并在对应项目目录中选择图片', () => {
  const a = { src: 'a.jpg' }, b = { src: 'b.jpg' }, explicit = { src: 'chosen.jpg' };
  const images = { '@content/project/aitai/IMG_1198_1.JPG': a, '@content/project/dailyup/IMG_1199_1.JPG': b };
  assert.equal(resolveProjectCover('aitai/zh', undefined, images), a);
  assert.equal(resolveProjectCover('dailyup/zh', undefined, images), b);
  assert.equal(resolveProjectCover('aitai/ja', explicit, images), explicit);
  assert.equal(resolveProjectCover('missing/zh', undefined, images), undefined);
  assert.equal(resolveProjectCover('ait/zh', undefined, images), undefined);
  assert.equal(resolveProjectCover('aitai/zh', undefined, { ...images, '@content/project/aitai/cover.png': explicit }), explicit);
});


test('项目级标准键存在时，旧主题键不能覆盖空值或缺省意图', () => {
  assert.equal(contentField({ postImage: null, cover: 'legacy.jpg' }, 'postImage', 'cover'), null);
  assert.equal(normalizeProjectData({ index: null, order: 1 }).index, CONTENT_DEFAULTS.projectIndex);
  assert.equal(normalizeProjectData({ index: '', order: 1 }).index, '');
  assert.equal(contentField({ description: '', excerpt: 'legacy' }, 'description', 'excerpt'), '');
  assert.deepEqual(normalizeProjectData({ index: '04', order: 1, tags: [], tag: ['legacy'], draft: true }), {
    index: '04', order: 1, tags: [], tag: ['legacy'], draft: true,
    year: '', role: '', summary: '', cover: undefined, palette: [...CONTENT_DEFAULTS.projectPalette],
  });
});

test('公共项目填充一致，规范键优先且不改写输入', () => {
  const source = { order: 4, year: 2026, description: '兼容说明', tag: 'Astro, GSAP' };
  const before = JSON.stringify(source); const data = normalizeProjectData(source);
  assert.equal(data.index, '4');assert.equal(data.year, '2026');
  assert.equal(data.summary, '兼容说明');assert.deepEqual(data.tags, ['Astro', 'GSAP']);
  assert.equal(data.draft, false);assert.equal(JSON.stringify(source), before);
});

test('Zes4U 相册键和字段优先于旧主题的 id、src、caption 和 taken', () => {
  const [data] = normalizeAlbumIndex(JSON.stringify({ 'canonical.JPG': { id: 'old-id', src: 'old.jpg', title: ['标准标题'], caption: '旧标题', date: '', taken: '旧日期' } }));
  assert.equal(data.id, 'canonical.JPG');assert.equal(data.image, 'canonical.JPG');
  assert.equal(data.caption, '标准标题');assert.equal(data.taken, '');
});
