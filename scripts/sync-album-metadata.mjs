
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveThemePaths } from './resolve-theme-paths.mjs';
import { albumId } from './content/album.ts';
import matter from 'gray-matter';
import exifr from 'exifr';

const { contentRoot } = resolveThemePaths();
const root = path.join(contentRoot, 'album');

const mediaPattern = /\.(jpe?g|png|webp|avif|gif|mp4|webm|mov|m4v)$/i;
const videoPattern = /\.(mp4|webm|mov|m4v)$/i;
const photoPattern = /\.(jpe?g|png|webp|avif|gif)$/i;

// 只提取 Gallery 展示需要的字段。
const EXIF_FIELDS = [
  'Make',
  'Model',
  'LensModel',
  'FocalLength',
  'FNumber',
  'ExposureTime',
  'ISO',
  'ExposureCompensation',
  'DateTimeOriginal',
  'CreateDate',
];

async function readOptional(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function parseRecords(source, file) {
  if (source === undefined) return new Map();
  try {
    const data = JSON.parse(source);
    const groups = Array.isArray(data) ? data : [data];
    return new Map(groups.flatMap(group => Object.entries(group ?? {})));
  } catch (error) {
    throw new Error(`Could not parse ${path.relative(root, file)}: ${error.message}`);
  }
}

// 快门速度转换：0.002 -> 1/500s
function formatShutterSpeed(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return '';
  }

  if (value >= 1) {
    return `${Number(value.toFixed(2))}s`;
  }

  const denominator = Math.round(1 / value);
  return denominator > 0 ? `1/${denominator}s` : `${value}s`;
}

// 曝光补偿转换：0.3 -> +0.3 EV
function formatExposureCompensation(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';

  const formatted = Number(value.toFixed(2));
  return `${formatted > 0 ? '+' : ''}${formatted} EV`;
}

// 拍摄日期转换
function formatExifDate(value) {
  if (!value) return '';

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  // 使用本地日期，避免时区转换导致日期偏移。
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  return date.toISOString().slice(0, 10);
}

/**
 * 从图片文件中读取 EXIF。
 * 没有 EXIF 或读取失败时返回空对象。
 */
async function readExif(filePath) {
  try {
    const data = await exifr.parse(filePath, EXIF_FIELDS);

    if (!data) return {};

    const make = typeof data.Make === 'string'
      ? data.Make.trim()
      : '';

    const model = typeof data.Model === 'string'
      ? data.Model.trim()
      : '';

    // 避免出现 Canon Canon EOS R8 这样的重复品牌名。
    const camera =
      model && make &&
      model.toLowerCase().startsWith(make.toLowerCase())
        ? model
        : [make, model].filter(Boolean).join(' ');

    return {
      camera,

      lens:
        typeof data.LensModel === 'string'
          ? data.LensModel.trim()
          : '',

      focalLength:
        typeof data.FocalLength === 'number'
          ? `${data.FocalLength}mm`
          : '',

      aperture:
        typeof data.FNumber === 'number'
          ? `f/${Number(data.FNumber.toFixed(1))}`
          : '',

      shutterSpeed: formatShutterSpeed(data.ExposureTime),

      iso:
        typeof data.ISO === 'number' || typeof data.ISO === 'string'
          ? String(data.ISO)
          : '',

      exposureCompensation: formatExposureCompensation(
        data.ExposureCompensation,
      ),

      dateTaken: formatExifDate(
        data.DateTimeOriginal ?? data.CreateDate,
      ),
    };
  } catch (error) {
    console.warn(
      `Could not read EXIF from ${filePath}: ${error.message}`,
    );

    return {};
  }
}

function normalizedRecord(
  file,
  saved = {},
  defaultCategory = '',
  extractedExif = {},
) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
    saved = {};
  }

  const category = Object.hasOwn(saved, 'category')
    ? saved.category ?? ''
    : defaultCategory;

  const legacyTitle =
    saved.title &&
    typeof saved.title === 'object' &&
    !Array.isArray(saved.title)
      ? saved.title
      : {};

  const singleTitle =
    typeof saved.title === 'string' ? saved.title : '';

  const titles = Array.isArray(saved.title)
    ? saved.title
    : [
        saved.en?.title ?? legacyTitle.en ?? singleTitle,
        saved.zh?.title ?? legacyTitle.zh ?? singleTitle,
        saved.ja?.title ?? legacyTitle.ja ?? singleTitle,
      ];

  const legacyDescription = saved.description;

  const textValues =
    Array.isArray(saved.text) && saved.text.length > 0
      ? saved.text
      : saved.text &&
          typeof saved.text === 'object' &&
          !Array.isArray(saved.text)
        ? [saved.text.zh, saved.text.en, saved.text.ja]
        : Array.isArray(legacyDescription)
          ? [
              legacyDescription[1],
              legacyDescription[0],
              legacyDescription[2],
            ]
          : legacyDescription &&
              typeof legacyDescription === 'object'
            ? [
                legacyDescription.zh,
                legacyDescription.en,
                legacyDescription.ja,
              ]
            : ['', '', ''];

  const savedExif =
    saved.exif &&
    typeof saved.exif === 'object' &&
    !Array.isArray(saved.exif)
      ? saved.exif
      : {};

  // 人工维护的数据优先于自动读取的数据。
  const mergedExif = {};

  for (const key of [
    'camera',
    'lens',
    'focalLength',
    'aperture',
    'shutterSpeed',
    'iso',
    'exposureCompensation',
  ]) {
    const manualValue = savedExif[key];
    const automaticValue = extractedExif[key];

    // 旧版本默认的 Canon EOS R8 视为占位值。
    const isLegacyCameraPlaceholder =
      key === 'camera' &&
      manualValue === 'Canon EOS R8' &&
      automaticValue;

    mergedExif[key] =
      manualValue !== undefined &&
      manualValue !== null &&
      manualValue !== '' &&
      !isLegacyCameraPlaceholder
        ? String(manualValue)
        : automaticValue == null
          ? ''
          : String(automaticValue);
  }

  return {
    draft: typeof saved.draft === 'boolean'
      ? saved.draft
      : false,

    type: videoPattern.test(file) ? 'video' : 'photo',

    category,

    tag: Array.isArray(saved.tag) ? saved.tag : [],

    location:
      typeof saved.location === 'string'
        ? saved.location
        : '',

    date: saved.date || extractedExif.dateTaken || '',

    photographer: saved.photographer ?? 'zes',

    title: [0, 1, 2].map((index) =>
      typeof titles[index] === 'string' ? titles[index] : '',
    ),

    description:
      typeof legacyDescription === 'string'
        ? legacyDescription
        : '',

    text: [0, 1, 2].map((index) =>
      typeof textValues[index] === 'string'
        ? textValues[index]
        : '',
    ),

    exif: mergedExif,

    related: Array.isArray(saved.related)
      ? saved.related
      : [],
  };
}

function endOfJsonString(source, start) {
  for (let i = start + 1; i < source.length; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === '"') return i + 1;
  }
  return -1;
}

function endOfJsonObject(source, start) {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '"') {
      const end = endOfJsonString(source, i);
      if (end < 0) return -1;
      i = end - 1;
    } else if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

// Migrate only complete legacy photo objects. Keep malformed examples in the prose.
function extractPhotos(body, saved) {
  const prose = [];
  let cursor = 0;
  let last = 0;
  while (cursor < body.length) {
    const start = body.indexOf('"', cursor);
    if (start < 0) break;
    cursor = endOfJsonString(body, start);
    if (cursor < 0) break;

    let valueStart = cursor;
    while (/\s/.test(body[valueStart] ?? '')) valueStart++;
    if (body[valueStart++] !== ':') continue;
    while (/\s/.test(body[valueStart] ?? '')) valueStart++;
    if (body[valueStart] !== '{') continue;

    try {
      const file = JSON.parse(body.slice(start, cursor));
      if (!mediaPattern.test(file)) continue;
      const end = endOfJsonObject(body, valueStart);
      if (end < 0) continue;
      const record = JSON.parse(body.slice(valueStart, end));
      if (!saved.has(file)) saved.set(file, record);
      prose.push(body.slice(last, start));
      last = cursor = end;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  if (!last) return body.trim();
  prose.push(body.slice(last));
  return prose.join('').replace(/^\s*[\[\],]+\s*$/gmu, '').trim();
}

function readPortfolio(source, saved) {
  const { data, content } = matter(source ?? '');
  const { photos, ...metadata } = data;
  if (photos && typeof photos === 'object' && !Array.isArray(photos)) {
    for (const [file, record] of Object.entries(photos)) {
      if (!saved.has(file)) saved.set(file, record);
    }
  }
  const category = typeof metadata.category === 'string' ? metadata.category : '';
  return { metadata, category, prose: extractPhotos(content, saved) };
}

function portfolioDocument(directory, { metadata, category, prose }, files, photos) {
  const requested = typeof metadata.heroImage === 'string' ? metadata.heroImage.trim() : '';
  const canCover = file => photoPattern.test(file) && !photos[file].draft;
  const heroImage = files.includes(requested) && canCover(requested) ? requested : files.find(canCover) ?? ' ';
  const frontmatter = {
    ...metadata,
    title: metadata.title ?? path.basename(directory),
    description: metadata.description ?? '',
    pubDate: metadata.pubDate ?? new Date().toISOString().slice(0, 10),
    category,
    tag: Array.isArray(metadata.tag) ? metadata.tag : [],
    heroImage,
    draft: metadata.draft === true,
  };
  return matter.stringify(prose ? `\n${prose}\n` : '\n', frontmatter);
}

function linkPhotos(folder, files, saved, photos) {
  const idFor = file => albumId(path.posix.join(folder, file));
  const oldIds = new Set([...saved.keys()].map(idFor));
  const ids = files.map(idFor);
  files.forEach((file, i) => {
    const related = new Set(photos[file].related.filter(id => typeof id === 'string' && !oldIds.has(id)));
    for (const id of ids) related.add(id);
    related.delete(ids[i]);
    photos[file].related = [...related];
  });
}

async function syncDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = entries.filter(entry => entry.isFile() && mediaPattern.test(entry.name))
    .map(entry => entry.name).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const folder = path.relative(root, directory).split(path.sep).join('/');
  const indexFile = path.join(directory, 'mediameta.json');
  const portfolioFile = path.join(directory, 'portfolio.md');
  const indexSource = await readOptional(indexFile);
  const saved = parseRecords(indexSource, indexFile);
  const portfolioSource = folder ? await readOptional(portfolioFile) : undefined;
  const portfolio = folder ? readPortfolio(portfolioSource, saved) : undefined;

  const photos = {};
  let photoCount = 0;
  for (const file of files) {
    const isPhoto = photoPattern.test(file);
    if (isPhoto) photoCount++;
    const exif = isPhoto ? await readExif(path.join(directory, file)) : {};
    photos[file] = normalizedRecord(file, saved.get(file), portfolio?.category, exif);
  }

  if (portfolio) {
    linkPhotos(folder, files, saved, photos);
  } else {
    // Keep metadata for temporarily absent root photos untouched.
    for (const [file, record] of saved) {
      if (!(file in photos)) photos[file] = record;
    }
  }

  const index = JSON.stringify(photos, null, 2) + '\n';
  const document = portfolio && portfolioDocument(directory, portfolio, files, photos);
  if (index !== indexSource) await writeFile(indexFile, index);
  if (document !== portfolioSource) await writeFile(portfolioFile, document);
  const action = index !== indexSource || document !== portfolioSource ? 'Updated' : 'Unchanged';
  const detail = portfolio ? `${files.length} photos` : `${files.length} entries; EXIF checked for ${photoCount} photos`;
  console.log(`${action} ${path.relative(root, indexFile)} (${detail})`);

  for (const entry of entries) {
    if (entry.isDirectory()) await syncDirectory(path.join(directory, entry.name));
  }
}

await syncDirectory(root);
