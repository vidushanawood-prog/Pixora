import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyLicense,
  computeMetadataFingerprint,
  computeSourceDedupKey,
  inferCategoryFromQuery,
  isWallpaperCompatible,
  sanitizeExternalUrl,
  stripHtmlTags,
} from './discoveryLogic.ts';

test('classifyLicense approves CC0, Public Domain, CC BY, and CC BY-SA', () => {
  const cc0 = classifyLicense({
    provider: 'wikimedia',
    licenseName: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    creator: 'Jane Doe',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Test.jpg',
    title: 'Alpine Lake',
  });
  assert.equal(cc0.verificationStatus, 'approved');
  assert.equal(cc0.allowsRedistribution, true);
  assert.equal(cc0.storeInFirebaseStorage, true);
  assert.equal(cc0.attributionRequired, false);

  const bySa = classifyLicense({
    provider: 'openverse',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    creator: 'Alex',
    sourceUrl: 'https://openverse.org/image/123',
  });
  assert.equal(bySa.verificationStatus, 'approved');
  assert.equal(bySa.shareAlike, true);
  assert.equal(bySa.attributionRequired, true);
});

test('classifyLicense routes NC/ND licenses to pending_verification', () => {
  const ncNd = classifyLicense({
    provider: 'internet-archive',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    creator: 'Archive Artist',
    sourceUrl: 'https://archive.org/details/sample',
  });
  assert.equal(ncNd.verificationStatus, 'pending_verification');
  assert.equal(ncNd.allowsRedistribution, false);
  assert.equal(ncNd.storeInFirebaseStorage, false);
});

test('classifyLicense excludes unknown and All Rights Reserved items', () => {
  const unknown = classifyLicense({
    provider: 'wikimedia',
    licenseName: '',
    creator: 'Unknown',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Unknown.jpg',
  });
  assert.equal(unknown.verificationStatus, 'excluded');
  assert.equal(unknown.allowsRedistribution, false);

  const restricted = classifyLicense({
    provider: 'internet-archive',
    licenseName: 'All Rights Reserved',
    creator: 'Studio',
    sourceUrl: 'https://archive.org/details/restricted',
  });
  assert.equal(restricted.verificationStatus, 'excluded');
  assert.equal(restricted.storeInFirebaseStorage, false);
});

test('classifyLicense enforces remote-only rules for Unsplash and Pexels', () => {
  const unsplash = classifyLicense({
    provider: 'unsplash',
    creator: 'Sam',
    sourceUrl: 'https://unsplash.com/photos/abc',
  });
  assert.equal(unsplash.verificationStatus, 'approved');
  assert.equal(unsplash.storeInFirebaseStorage, false);
  assert.equal(unsplash.allowsRedistribution, false);

  const pexels = classifyLicense({
    provider: 'pexels',
    creator: 'Maya',
    sourceUrl: 'https://www.pexels.com/photo/123/',
  });
  assert.equal(pexels.verificationStatus, 'approved');
  assert.equal(pexels.storeInFirebaseStorage, false);
});

test('isWallpaperCompatible filters tiny icons and extreme banners', () => {
  assert.equal(isWallpaperCompatible(1920, 1080), true);
  assert.equal(isWallpaperCompatible(1440, 2560), true);
  assert.equal(isWallpaperCompatible(300, 300), false);
  assert.equal(isWallpaperCompatible(2400, 200), false);
});

test('dedup helpers and URL/HTML sanitizers behave deterministically', () => {
  assert.equal(computeSourceDedupKey('nasa', 'PIA001'), 'nasa:pia001');
  assert.equal(
    computeMetadataFingerprint('Blue Sky!', 'Elena Vance', 1920, 1080),
    computeMetadataFingerprint('blue sky', 'elena_vance', 1922, 1081),
  );
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('https://images-assets.nasa.gov/a.jpg'), 'https://images-assets.nasa.gov/a.jpg');
  assert.equal(stripHtmlTags('<b>Sunset</b> &amp; Sea'), 'Sunset & Sea');
  assert.equal(inferCategoryFromQuery('deep space nebula'), 'Space');
  assert.equal(inferCategoryFromQuery('mystic dragon castle'), 'Fantasy');
});
