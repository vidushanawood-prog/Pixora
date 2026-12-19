import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMasonryColumns,
  computePopularityScore,
  computeResolutionLabel,
  filterAndSortWallpapers,
  findSimilarWallpapers,
  formatCompactCount,
  getSearchSuggestions,
  normalizeTags,
  validateUploadInput,
} from './wallpaperLogic';
import type {WallpaperItem} from '../types/pixora';

function makeWp(overrides: Partial<WallpaperItem> = {}): WallpaperItem {
  return {
    id: overrides.id ?? 'wp-1',
    title: overrides.title ?? 'Obsidian Horizon',
    description: overrides.description ?? 'Minimalist dark mountain dusk',
    category: overrides.category ?? 'AMOLED',
    tags: overrides.tags ?? ['amoled', 'dark', 'minimal'],
    creatorId: overrides.creatorId ?? 'c1',
    creatorName: overrides.creatorName ?? 'Elena Vance',
    creatorHandle: overrides.creatorHandle ?? 'elenavance',
    creatorAvatar: '',
    thumbnailUrl: 'test.jpg',
    originalUrl: 'test.jpg',
    width: overrides.width ?? 1440,
    height: overrides.height ?? 2560,
    fileSizeBytes: 2400000,
    resolutionLabel: 'QHD+',
    dominantColors: ['#000000', '#7C5CFF'],
    contentHash: overrides.contentHash ?? 'hash-1',
    ownershipConfirmed: true,
    status: overrides.status ?? 'approved',
    likesCount: overrides.likesCount ?? 100,
    savesCount: overrides.savesCount ?? 40,
    downloadsCount: overrides.downloadsCount ?? 20,
    createdAt: overrides.createdAt ?? '2026-12-10T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-10T10:00:00.000Z',
  };
}

test('normalizeTags deduplicates, lowercases, and enforces max limit', () => {
  const tags = normalizeTags('#AMOLED, dark, amoled, Minimal Art, t1, t2, t3, t4, t5, t6, t7, t8, t9');
  assert.equal(tags.includes('amoled'), true);
  assert.equal(tags.filter((t) => t === 'amoled').length, 1);
  assert.equal(tags.includes('minimal-art'), true);
  assert.equal(tags.length, 10);
});

test('filterAndSortWallpapers hides pending items unless owned and sorts by popularity', () => {
  const items = [
    makeWp({id: 'a', status: 'approved', likesCount: 10, savesCount: 2, downloadsCount: 1, category: 'Cars'}),
    makeWp({id: 'b', status: 'approved', likesCount: 500, savesCount: 100, downloadsCount: 80, category: 'AMOLED'}),
    makeWp({id: 'c', status: 'pending', creatorId: 'me', category: 'AMOLED'}),
    makeWp({id: 'd', status: 'pending', creatorId: 'other', category: 'AMOLED'}),
  ];
  const publicFeed = filterAndSortWallpapers(items, {sort: 'popular'});
  assert.deepEqual(
    publicFeed.map((w) => w.id),
    ['b', 'a'],
  );

  const myFeed = filterAndSortWallpapers(items, {
    category: 'AMOLED',
    includePendingForUserId: 'me',
  });
  assert.deepEqual(
    myFeed.map((w) => w.id).sort(),
    ['b', 'c'],
  );
});

test('validateUploadInput rejects invalid MIME, missing ownership, and duplicate hash', () => {
  const bad = validateUploadInput({
    title: 'A',
    description: '',
    category: '',
    tags: [],
    fileType: 'application/pdf',
    fileSizeBytes: 20 * 1024 * 1024,
    width: 200,
    height: 200,
    ownershipConfirmed: false,
    contentHash: 'dup1',
    existingHashes: ['dup1'],
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.category);
  assert.ok(bad.errors.file);
  assert.ok(bad.errors.dimensions);
  assert.ok(bad.errors.ownership);

  const good = validateUploadInput({
    title: 'Midnight Ridge',
    description: 'Clean shot from alpine pass',
    category: 'Nature',
    tags: ['nature', 'night'],
    fileType: 'image/jpeg',
    fileSizeBytes: 3_500_000,
    width: 1440,
    height: 2560,
    ownershipConfirmed: true,
    contentHash: 'unique-hash',
    existingHashes: ['dup1'],
  });
  assert.equal(good.valid, true);
  assert.deepEqual(good.errors, {});
});

test('buildMasonryColumns balances heights across columns', () => {
  const items = [
    makeWp({id: '1', width: 1000, height: 2000}), // tall
    makeWp({id: '2', width: 1000, height: 600}), // wide
    makeWp({id: '3', width: 1000, height: 600}), // wide
    makeWp({id: '4', width: 1000, height: 600}), // wide
  ];
  const cols = buildMasonryColumns(items, 2);
  assert.equal(cols.length, 2);
  assert.equal(cols[0].length, 1);
  assert.equal(cols[1].length, 3);
});

test('findSimilarWallpapers ranks matching category and tags first', () => {
  const target = makeWp({id: 't', category: 'Space', tags: ['nebula', 'cosmos']});
  const pool = [
    target,
    makeWp({id: 'car', category: 'Cars', tags: ['coupe']}),
    makeWp({id: 'neb', category: 'Space', tags: ['nebula', 'stars']}),
    makeWp({id: 'abs', category: 'Abstract', tags: ['cosmos']}),
  ];
  const similar = findSimilarWallpapers(target, pool, 2);
  assert.equal(similar[0].id, 'neb');
  assert.equal(similar[1].id, 'abs');
});

test('formatting and search suggestions work accurately', () => {
  assert.equal(formatCompactCount(950), '950');
  assert.equal(formatCompactCount(14500), '14.5K');
  assert.equal(formatCompactCount(2100000), '2.1M');
  assert.equal(computeResolutionLabel(3840, 2160), '4K');
  assert.equal(computeResolutionLabel(1440, 2560), 'QHD+');
  assert.equal(computePopularityScore(makeWp({likesCount: 10, savesCount: 5, downloadsCount: 2})), 26);

  const suggestions = getSearchSuggestions('amo', [makeWp({title: 'AMOLED Waves', tags: ['amoled']})], ['AMOLED', 'Cars']);
  assert.ok(suggestions.includes('AMOLED'));
  assert.ok(suggestions.includes('AMOLED Waves'));
});
