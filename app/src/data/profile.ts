import { create } from 'zustand';
import { FLINKI_FURS } from '../components/mascot/Flinki';

/** PRF-01: the student's own profile — a nickname and a fox avatar. Nothing else. */
export interface Profile {
  nick: string;
  /** index into FLINKI_FURS */
  avatar: number;
  /** ISO time of the last change; '' = never changed (PRF-04: the Drive copy wins) */
  updatedAt: string;
}

export const PROFILE_KEY = 'startklar_profile';
export const NICK_MAX = 20;
export const PROFILE_FORMAT = 'startklar-profile';
export const defaultProfile = (): Profile => ({ nick: '', avatar: 0, updatedAt: '' });

/** Accepts only well-formed values (local storage or a Drive file can be anything). */
export function cleanProfile(raw: unknown): Profile | null {
  const x = raw as Partial<Profile> | null;
  if (!x || typeof x !== 'object') return null;
  if (typeof x.nick !== 'string' || typeof x.updatedAt !== 'string') return null;
  const avatar = Number.isInteger(x.avatar) ? (x.avatar as number) : 0;
  return {
    nick: x.nick.slice(0, NICK_MAX),
    avatar: avatar >= 0 && avatar < FLINKI_FURS.length ? avatar : 0,
    updatedAt: x.updatedAt,
  };
}

export function loadProfile(storage?: Storage): Profile {
  try {
    const st = storage ?? localStorage;
    return cleanProfile(JSON.parse(st.getItem(PROFILE_KEY) ?? 'null')) ?? defaultProfile();
  } catch {
    return defaultProfile();
  }
}

function persist(p: Profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    // storage unavailable: the profile lives for this visit only
  }
}

interface ProfileState {
  profile: Profile;
  /** a change by the student: new updatedAt */
  edit: (patch: Partial<Pick<Profile, 'nick' | 'avatar'>>) => void;
  /** PRF-04: a newer copy from the Drive */
  replace: (p: Profile) => void;
}

export const useProfile = create<ProfileState>((set, get) => ({
  profile: loadProfile(),
  edit: (patch) => {
    const p = {
      ...get().profile,
      ...patch,
      nick: (patch.nick ?? get().profile.nick).slice(0, NICK_MAX),
      updatedAt: new Date().toISOString(),
    };
    persist(p);
    set({ profile: p });
  },
  replace: (p) => {
    persist(p);
    set({ profile: p });
  },
}));
