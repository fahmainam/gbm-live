import type { Announcement, BroadcastState, Override } from './types.ts';

export const TZ = 'Asia/Qatar';
export const GAP_SECONDS = 0.8;

export type Reason =
  | 'missing' | 'deleted' | 'hidden' | 'draft' | 'awaiting approval' | 'rejected'
  | 'unverified source' | 'scheduled' | 'expired' | 'not targeted';

const targeted = (targets: string[] | undefined, screenId?: string) =>
  !screenId || !targets || targets.includes('all') || targets.includes(screenId);

/** Why an announcement would not play right now on a screen, or null if it would. */
export function whyNot(a: Announcement | undefined, at: number = Date.now(), screenId?: string): Reason | null {
  if (!a) return 'missing';
  if (a.deleted) return 'deleted';
  if (a.hidden) return 'hidden';
  if (a.status === 'draft') return 'draft';
  if (a.status === 'pending') return 'awaiting approval';
  if (a.status === 'rejected') return 'rejected';
  // Government information is never broadcast until a person has verified the source.
  if (a.category === 'government' && !a.verified) return 'unverified source';
  if (a.start && Date.parse(a.start) > at) return 'scheduled';
  if (a.end && Date.parse(a.end) <= at) return 'expired';
  if (!targeted(a.targets, screenId)) return 'not targeted';
  return null;
}

/**
 * The items a screen plays, in order. Playlist order is the play order (deterministic);
 * P0/P1 interruptions are handled by overrides, and P2 items only appear inside their window.
 */
export function eligible(state: BroadcastState, playlistId: string, at: number = Date.now(), screenId?: string): Announcement[] {
  const pl = state.playlists.find(p => p.id === playlistId) ?? state.playlists[0];
  if (!pl) return [];
  const byId = new Map(state.announcements.map(a => [a.id, a]));
  return pl.items.map(id => byId.get(id)).filter((a): a is Announcement => !whyNot(a, at, screenId));
}

/** The breaking-news or emergency override a screen must show now, if any. */
export function activeOverride(state: BroadcastState, screenId?: string, at: number = Date.now()): Override | null {
  const o = state.override;
  if (!o || o.dismissed) return null;
  if (o.expiresAt && Date.parse(o.expiresAt) <= at) return null;
  if (!targeted(o.targets, screenId)) return null;
  return o;
}

/** Seconds an item occupies on air: intro + content + a short gap. */
export function itemSeconds(a: Announcement): number {
  const intro = a.intro?.enabled ? (+a.intro.duration || 0) : 0;
  return intro + (+a.duration || 0) + GAP_SECONDS;
}

/** Total loop length of what a screen will play now. */
export function loopSeconds(state: BroadcastState, playlistId: string, at?: number, screenId?: string): number {
  return eligible(state, playlistId, at, screenId).reduce((s, a) => s + itemSeconds(a), 0);
}

/** Which item is on air at a moment, given when the loop started. */
export function onAir(state: BroadcastState, playlistId: string, loopStart: number, at: number = Date.now(), screenId?: string) {
  const items = eligible(state, playlistId, at, screenId);
  const total = items.reduce((s, a) => s + itemSeconds(a), 0);
  if (!items.length || total <= 0) return null;
  let offset = ((at - loopStart) / 1000) % total;
  for (const item of items) {
    const len = itemSeconds(item);
    if (offset < len) return { item, offset, remaining: len - offset };
    offset -= len;
  }
  return null;
}

export function dohaTime(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d);
}
