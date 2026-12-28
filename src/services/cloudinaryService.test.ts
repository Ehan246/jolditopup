import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCloudinaryTransformation,
  CLOUDINARY_CONFIG,
  isCloudinaryUrl,
  transformCloudinaryBannerUrl,
  transformCloudinaryFaviconUrl,
  transformCloudinaryGameIconUrl,
  transformCloudinaryLogoUrl,
  transformCloudinaryPackageIconUrl,
  transformCloudinaryPopupUrl,
} from './cloudinaryService.ts';

test('CLOUDINARY_CONFIG exposes expected Cloud Name, unsigned preset, and endpoint', () => {
  assert.equal(CLOUDINARY_CONFIG.cloudName, 'llejx9eu');
  assert.equal(CLOUDINARY_CONFIG.uploadPreset, 'joldi_topup_preset');
  assert.equal(
    CLOUDINARY_CONFIG.uploadEndpoint,
    'https://api.cloudinary.com/v1_1/llejx9eu/image/upload'
  );
});

test('transformCloudinaryBannerUrl inserts /c_fill,w_1920,h_600/ right after /upload/', () => {
  const original =
    'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_banners/sample.jpg';
  const transformed = transformCloudinaryBannerUrl(original);
  assert.equal(
    transformed,
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_1920,h_600/v1741876543/joldi_banners/sample.jpg'
  );
});

test('transformCloudinaryFaviconUrl inserts /c_fill,w_32,h_32/ right after /upload/', () => {
  const original =
    'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/fav.png';
  const transformed = transformCloudinaryFaviconUrl(original);
  assert.equal(
    transformed,
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_32,h_32/v1741876543/joldi_branding/fav.png'
  );
});

test('transformCloudinaryGameIconUrl inserts /c_fill,w_256,h_256/ right after /upload/', () => {
  const original =
    'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_games/game_sample.png';
  const transformed = transformCloudinaryGameIconUrl(original);
  assert.equal(
    transformed,
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_256,h_256/v1741876543/joldi_games/game_sample.png'
  );
});

test('transformCloudinaryPackageIconUrl inserts /c_fill,w_64,h_64/ right after /upload/', () => {
  const original =
    'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_packages/pkg_sample.png';
  const transformed = transformCloudinaryPackageIconUrl(original);
  assert.equal(
    transformed,
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_64,h_64/v1741876543/joldi_packages/pkg_sample.png'
  );
});

test('transformCloudinaryLogoUrl and transformCloudinaryPopupUrl insert expected transforms', () => {
  const logoRaw =
    'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/logo.png';
  assert.equal(
    transformCloudinaryLogoUrl(logoRaw),
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fit,w_320,h_96/v1741876543/joldi_branding/logo.png'
  );

  const popupRaw =
    'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_popups/promo.jpg';
  assert.equal(
    transformCloudinaryPopupUrl(popupRaw),
    'https://res.cloudinary.com/llejx9eu/image/upload/c_limit,w_900,h_600/v1741876543/joldi_popups/promo.jpg'
  );
});

test('applyCloudinaryTransformation avoids duplicating identical transformations and preserves non-Cloudinary URLs', () => {
  const alreadyTransformed =
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_1920,h_600/v1741876543/banner.jpg';
  assert.equal(
    applyCloudinaryTransformation(alreadyTransformed, 'c_fill,w_1920,h_600'),
    alreadyTransformed
  );

  const nonCloudinary = 'https://example.com/images/banner.jpg';
  assert.equal(
    applyCloudinaryTransformation(nonCloudinary, 'c_fill,w_256,h_256'),
    nonCloudinary
  );

  assert.equal(isCloudinaryUrl(alreadyTransformed), true);
  assert.equal(isCloudinaryUrl(nonCloudinary), false);
});
