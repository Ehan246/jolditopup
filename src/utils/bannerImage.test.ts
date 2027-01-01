import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNER_TARGET_HEIGHT,
  BANNER_TARGET_WIDTH,
  computeBannerCropRect,
  computeSquareCropRect,
  evaluateBannerAspectRatio,
  formatAspectRatioLabel,
  formatFileBytes,
  validateBannerImageFile,
  validateFaviconImageFile,
} from './bannerImage.ts';
import {
  normalizeRealtimeBanners,
  serializeBannerForRtdb,
} from './adminLogic.ts';

test('computeBannerCropRect preserves 16:5 (1920x600) crop across wide, tall, square, and matching sources', () => {
  const exact = computeBannerCropRect(1920, 600);
  assert.deepEqual(exact, {
    sx: 0,
    sy: 0,
    sw: 1920,
    sh: 600,
    targetWidth: BANNER_TARGET_WIDTH,
    targetHeight: BANNER_TARGET_HEIGHT,
  });

  // 16:9 image (1920x1080) is taller than 16:5 -> keeps full width and crops top/bottom evenly
  const hd = computeBannerCropRect(1920, 1080);
  assert.equal(hd.sx, 0);
  assert.equal(hd.sw, 1920);
  assert.equal(hd.sh, 600);
  assert.equal(hd.sy, 240);

  // Ultra-wide image (4000x800, ratio 5.0 > 3.2) -> keeps full height and crops left/right evenly
  const ultrawide = computeBannerCropRect(4000, 800);
  assert.equal(ultrawide.sy, 0);
  assert.equal(ultrawide.sh, 800);
  assert.equal(ultrawide.sw, 2560);
  assert.equal(ultrawide.sx, 720);

  // Square image (1000x1000) -> keeps full width, crops height to 313 centered
  const square = computeBannerCropRect(1000, 1000);
  assert.equal(square.sw, 1000);
  assert.equal(square.sh, 313);
  assert.equal(square.sx, 0);
  assert.equal(square.sy, 344);
});

test('validateBannerImageFile accepts JPG/PNG/WebP within size limits and rejects invalid files', () => {
  assert.equal(validateBannerImageFile({ type: 'image/jpeg', size: 102400 }).valid, true);
  assert.equal(validateBannerImageFile({ type: 'image/png', size: 204800 }).valid, true);
  assert.equal(validateBannerImageFile({ type: 'image/webp', size: 51200 }).valid, true);

  assert.equal(validateBannerImageFile({ type: 'image/svg+xml', size: 1024 }).valid, false);
  assert.equal(validateBannerImageFile({ type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateBannerImageFile({ type: 'image/png', size: 0 }).valid, false);
  assert.equal(validateBannerImageFile({ type: 'image/png', size: 20 * 1024 * 1024 }).valid, false);
});

test('serializeBannerForRtdb and normalizeRealtimeBanners handle Firebase Storage URLs, order, and unsafe link stripping', () => {
  const longStorageUrl =
    'https://firebasestorage.googleapis.com/v0/b/otp-send-bot.firebasestorage.app/o/banners%2Fb1_1734100000000.jpg?alt=media&token=' +
    'a'.repeat(520);

  const rawMap = {
    b2: serializeBannerForRtdb(
      {
        id: 'b2',
        imageUrl: longStorageUrl,
        redirectLink: 'ff-diamond-bd',
        storagePath: 'banners/b2.jpg',
        createdAtMs: 2000,
      },
      1
    ),
    b1: serializeBannerForRtdb(
      {
        id: 'b1',
        imageUrl: 'https://cdn.example.com/hero.jpg',
        redirectLink: 'javascript:alert(1)',
        title: 'Winter Offer',
        createdAtMs: 1000,
      },
      0
    ),
    bad: {
      id: 'bad',
      imageUrl: 'javascript:evil()',
      order: 2,
    },
  };

  const normalized = normalizeRealtimeBanners(rawMap);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].id, 'b1');
  assert.equal(normalized[0].redirectLink, undefined);
  assert.equal(normalized[1].id, 'b2');
  assert.equal(normalized[1].imageUrl, longStorageUrl);
  assert.equal(normalized[1].storagePath, 'banners/b2.jpg');
  assert.equal(normalized[1].redirectLink, 'ff-diamond-bd');
});

test('formatFileBytes formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileBytes(512), '512 B');
  assert.equal(formatFileBytes(204800), '200 KB');
  assert.equal(formatFileBytes(1572864), '1.50 MB');
});

test('computeSquareCropRect crops landscape, portrait, and square images to centered 1:1 ratio for 32x32 favicon', () => {
  const square = computeSquareCropRect(512, 512, 32);
  assert.deepEqual(square, {
    sx: 0,
    sy: 0,
    sw: 512,
    sh: 512,
    targetWidth: 32,
    targetHeight: 32,
  });

  // Wide banner (800x400) -> side = 400, centered horizontally sx = 200
  const wide = computeSquareCropRect(800, 400, 32);
  assert.equal(wide.sw, 400);
  assert.equal(wide.sh, 400);
  assert.equal(wide.sx, 200);
  assert.equal(wide.sy, 0);

  // Tall portrait (300x600) -> side = 300, centered vertically sy = 150
  const tall = computeSquareCropRect(300, 600, 32);
  assert.equal(tall.sw, 300);
  assert.equal(tall.sh, 300);
  assert.equal(tall.sx, 0);
  assert.equal(tall.sy, 150);
});

test('validateFaviconImageFile accepts PNG/JPG/WebP/ICO under 10MB and rejects invalid formats', () => {
  assert.equal(validateFaviconImageFile({ type: 'image/png', size: 10240 }).valid, true);
  assert.equal(validateFaviconImageFile({ type: 'image/jpeg', size: 20480 }).valid, true);
  assert.equal(validateFaviconImageFile({ type: 'image/x-icon', size: 5120 }).valid, true);
  assert.equal(validateFaviconImageFile({ type: '', size: 5120, name: 'custom.ico' }).valid, true);

  assert.equal(validateFaviconImageFile({ type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateFaviconImageFile({ type: 'image/png', size: 0 }).valid, false);
  assert.equal(validateFaviconImageFile({ type: 'image/png', size: 15 * 1024 * 1024 }).valid, false);
});

test('evaluateBannerAspectRatio warns when far from recommended 3.2:1 and stays silent for matching ratios', () => {
  assert.equal(evaluateBannerAspectRatio(0, 600), null);
  assert.equal(evaluateBannerAspectRatio(1920, 0), null);

  assert.equal(formatAspectRatioLabel(1920, 600), '16:5');
  assert.equal(formatAspectRatioLabel(1920, 1080), '16:9');
  assert.equal(formatAspectRatioLabel(1000, 1000), '1:1');

  const exact = evaluateBannerAspectRatio(1920, 600);
  assert.ok(exact);
  assert.equal(exact.isFarFromRecommended, false);
  assert.equal(exact.direction, 'match');
  assert.equal(exact.message, undefined);

  const close = evaluateBannerAspectRatio(1200, 400);
  assert.ok(close);
  assert.equal(close.isFarFromRecommended, false);
  assert.equal(close.direction, 'match');

  const hd16x9 = evaluateBannerAspectRatio(1920, 1080);
  assert.ok(hd16x9);
  assert.equal(hd16x9.isFarFromRecommended, true);
  assert.equal(hd16x9.direction, 'too-tall');
  assert.match(hd16x9.message ?? '', /16:9/);
  assert.match(hd16x9.message ?? '', /taller/);
  assert.match(hd16x9.message ?? '', /without auto-cropping/);

  const ultraWide = evaluateBannerAspectRatio(4000, 800);
  assert.ok(ultraWide);
  assert.equal(ultraWide.isFarFromRecommended, true);
  assert.equal(ultraWide.direction, 'too-wide');
  assert.match(ultraWide.message ?? '', /5:1/);
  assert.match(ultraWide.message ?? '', /wider/);
});

