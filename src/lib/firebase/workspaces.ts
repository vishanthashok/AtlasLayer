'use client';

import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { getFirebaseClientAuth, getFirebaseClientDb } from './client';

export interface SavedWorkspace {
  id: string;
  name: string;
  module: 'atlas' | 'conflict' | 'parcelis' | 'fieldstone';
  center: [number, number]; // [lng, lat]
  zoom: number;
  basemap: 'dark' | 'light' | 'satellite';
  layers: {
    earthquakes: boolean;
    disasters: boolean;
    boundaries: boolean;
  };
  selectedLocation?: {
    name: string;
    lat: number;
    lng: number;
    countryCode?: string;
  } | null;
  updatedAt: string;
}

const LOCAL_KEY = 'atlaslayer_saved_workspaces_v1';

function readLocal(): SavedWorkspace[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedWorkspace[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(items: SavedWorkspace[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
  } catch {
    /* ignore quota errors */
  }
}

export function subscribeWorkspaces(
  onChange: (workspaces: SavedWorkspace[], source: 'firestore' | 'local') => void
): () => void {
  const db = getFirebaseClientDb();
  const auth = getFirebaseClientAuth();
  const uid = auth?.currentUser?.uid;

  if (db && uid) {
    const ref = collection(db, 'users', uid, 'workspaces');
    const q = query(ref, orderBy('updatedAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedWorkspace, 'id'>) }));
        onChange(list, 'firestore');
      },
      () => {
        onChange(readLocal(), 'local');
      }
    );
  }

  onChange(readLocal(), 'local');
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_KEY) onChange(readLocal(), 'local');
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }
  return () => {};
}

export async function saveWorkspace(workspace: SavedWorkspace): Promise<'firestore' | 'local'> {
  const db = getFirebaseClientDb();
  const auth = getFirebaseClientAuth();
  const uid = auth?.currentUser?.uid;

  if (db && uid) {
    const ref = doc(db, 'users', uid, 'workspaces', workspace.id);
    await setDoc(ref, workspace, { merge: true });
    return 'firestore';
  }

  const current = readLocal().filter((w) => w.id !== workspace.id);
  writeLocal([workspace, ...current]);
  return 'local';
}

export async function deleteWorkspace(id: string): Promise<'firestore' | 'local'> {
  const db = getFirebaseClientDb();
  const auth = getFirebaseClientAuth();
  const uid = auth?.currentUser?.uid;

  if (db && uid) {
    await deleteDoc(doc(db, 'users', uid, 'workspaces', id));
    return 'firestore';
  }

  writeLocal(readLocal().filter((w) => w.id !== id));
  return 'local';
}
