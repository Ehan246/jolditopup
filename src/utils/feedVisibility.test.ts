import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicFeedItem } from './feedVisibility';

test('unpaid and cancelled orders are hidden from the public feed', () => {
  for (const status of ['Pending', 'Failed', 'Cancelled'])
    assert.equal(isPublicFeedItem({ status }), false);
  for (const status of ['Paid', 'Processing', 'Completed'])
    assert.equal(isPublicFeedItem({ status }), true);
});
