export type Priority = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';
export type Status = 'draft' | 'pending' | 'approved' | 'rejected' | 'published';
export type Concept = 'network' | 'studio' | 'minimal';
export type Visibility = 'internal' | 'public';

export interface Intro { enabled: boolean; template: string; duration: number }

export interface Announcement {
  id: string;
  title: string;
  titleAr?: string;
  category: string;
  priority: Priority;
  status: Status;
  /** New announcements default to internal; public needs an explicit choice. */
  visibility: Visibility;
  duration: number;
  intro?: Intro;
  start?: string | null;
  end?: string | null;
  targets?: string[];
  verified?: boolean;
  hidden?: boolean;
  deleted?: boolean;
  playToEnd?: boolean;
}

export interface Playlist { id: string; name: string; items: string[] }

export interface Screen {
  id: string;
  name: string;
  playlistId: string;
  /** Broadcast look is chosen per screen (decided 2026-12-17). */
  concept: Concept;
  language: 'en' | 'ar' | 'both';
}

export interface Override {
  id: string;
  priority: 'P0' | 'P1';
  title: string;
  message?: string;
  targets?: string[];
  expiresAt?: string | null;
  dismissed?: boolean;
  mode?: 'fullscreen' | 'scroll';
}

export interface BroadcastState {
  announcements: Announcement[];
  playlists: Playlist[];
  screens: Screen[];
  override?: Override | null;
}
