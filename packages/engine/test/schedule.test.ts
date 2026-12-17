import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whyNot, eligible, activeOverride, itemSeconds, onAir, dohaTime } from '../src/index.ts';
import type { Announcement, BroadcastState } from '../src/index.ts';

const NOW = Date.parse('2026-12-17T09:00:00Z');
const a = (o: Partial<Announcement>): Announcement => ({
  id: 'x', title: 'Demo', category: 'corporate', priority: 'P3', status: 'published',
  visibility: 'internal', duration: 10, ...o,
});

test('published item plays', () => assert.equal(whyNot(a({}), NOW), null));
test('drafts, pending and rejected never play', () => {
  assert.equal(whyNot(a({ status: 'draft' }), NOW), 'draft');
  assert.equal(whyNot(a({ status: 'pending' }), NOW), 'awaiting approval');
  assert.equal(whyNot(a({ status: 'rejected' }), NOW), 'rejected');
});
test('unverified government info is held back', () => {
  assert.equal(whyNot(a({ category: 'government' }), NOW), 'unverified source');
  assert.equal(whyNot(a({ category: 'government', verified: true }), NOW), null);
});
test('schedule window', () => {
  assert.equal(whyNot(a({ start: '2026-12-18T00:00:00Z' }), NOW), 'scheduled');
  assert.equal(whyNot(a({ end: '2026-12-17T08:00:00Z' }), NOW), 'expired');
});
test('targeting', () => {
  assert.equal(whyNot(a({ targets: ['lounge'] }), NOW, 'reception'), 'not targeted');
  assert.equal(whyNot(a({ targets: ['all'] }), NOW, 'reception'), null);
});

const state: BroadcastState = {
  announcements: [a({ id: 'one', duration: 9.2 }), a({ id: 'two', hidden: true }), a({ id: 'three', duration: 4.2, intro: { enabled: true, template: 'network', duration: 5 } })],
  playlists: [{ id: 'main', name: 'Main', items: ['one', 'two', 'three'] }],
  screens: [],
};

test('eligible keeps playlist order and drops hidden items', () => {
  assert.deepEqual(eligible(state, 'main', NOW).map(x => x.id), ['one', 'three']);
});
test('itemSeconds includes intro and gap', () => {
  assert.equal(itemSeconds(state.announcements[2]), 10);
});
test('onAir walks the loop deterministically', () => {
  assert.equal(onAir(state, 'main', NOW, NOW + 1000)?.item.id, 'one');
  assert.equal(onAir(state, 'main', NOW, NOW + 12_000)?.item.id, 'three');
  assert.equal(onAir(state, 'main', NOW, NOW + 21_000)?.item.id, 'one');
});
test('override respects targets, expiry and dismissal', () => {
  const s = { ...state, override: { id: 'b', priority: 'P1' as const, title: 'Breaking', targets: ['reception'], expiresAt: '2026-12-17T10:00:00Z' } };
  assert.equal(activeOverride(s, 'reception', NOW)?.id, 'b');
  assert.equal(activeOverride(s, 'lounge', NOW), null);
  assert.equal(activeOverride(s, 'reception', Date.parse('2026-12-17T10:00:01Z')), null);
  assert.equal(activeOverride({ ...s, override: { ...s.override, dismissed: true } }, 'reception', NOW), null);
});
test('clock uses Doha time', () => assert.equal(dohaTime(new Date(NOW)), '12:00:00'));
