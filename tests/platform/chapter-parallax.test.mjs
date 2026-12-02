import test from 'node:test';
import assert from 'node:assert/strict';
import {photoShift} from '../../public/js/chapter-parallax.js';

test('photo edges stay outside the aperture at fractional sizes and both scroll extremes', () => {
 for (const height of [1, 343.25, 843.875, 900, 1180.5, 1366, 2700]) {
  const bleed = height * .08, layer = height + 2 * bleed;
  for (const viewport of [320, 844, 900, 1180, 1366]) {
   for (const top of [-1e8, -height, -.5, 0, viewport / 2, viewport, 1e8]) {
    const translation = photoShift(top, height, viewport) * layer / 100;
    assert.ok(-bleed + translation <= 0 && layer - bleed + translation >= height);
   }
  }
 }
 assert.equal(photoShift(NaN, 800, 600), 0);
 assert.equal(photoShift(300, 0, 600), 0);
});
