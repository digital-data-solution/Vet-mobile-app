/**
 * visitQueue.ts — record a NEW consultation with no internet (farm / house
 * calls) and upload it later.
 *
 * Only new visit records are queued. Bills, payments and bookings still need
 * a live connection (see offlineCache.ts for why money is never queued).
 * Each queued visit carries a clientRef; the server returns the existing
 * record for a clientRef it has already saved, so a retry can never create a
 * duplicate — even if the first upload actually reached the server before
 * the connection dropped.
 *
 * Stored per signed-in person (owner vs individual staff login) so a shared
 * clinic phone never uploads one person's notes under another's name.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../api/supabase';
import { businessFetch } from '../api/client';
import { loadStaffSession } from './businessSession';

export interface QueuedVisit { clientRef: string; patientId: string; patientName: string; body: any; queuedAt: string; lastError?: string }

async function key(): Promise<string> {
  try { const s = await loadStaffSession(); if (s?.staff?.id) return `xv_visitq:staff:${s.staff.id}`; } catch {}
  try { const { data: { session } } = await supabase.auth.getSession(); if (session?.user?.id) return `xv_visitq:owner:${session.user.id}`; } catch {}
  return 'xv_visitq:anon';
}

export function newClientRef(): string {
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function pendingVisits(): Promise<QueuedVisit[]> {
  try { return JSON.parse((await AsyncStorage.getItem(await key())) || '[]'); } catch { return []; }
}

async function write(list: QueuedVisit[]) {
  await AsyncStorage.setItem(await key(), JSON.stringify(list));
}

export async function queueVisit(v: Omit<QueuedVisit, 'queuedAt'>): Promise<void> {
  const list = await pendingVisits();
  if (!list.some((x) => x.clientRef === v.clientRef)) list.push({ ...v, queuedAt: new Date().toISOString() });
  await write(list);
}

export const isNetworkFailure = (res: { status: number }) => res.status === 0 || res.status === 408;

let syncing = false;
/** Upload everything queued. Returns how many were uploaded / still waiting. */
export async function syncVisits(): Promise<{ uploaded: number; waiting: number; failed: QueuedVisit[] }> {
  if (syncing) { const l = await pendingVisits(); return { uploaded: 0, waiting: l.length, failed: [] }; }
  syncing = true;
  try {
    const list = await pendingVisits();
    const keep: QueuedVisit[] = []; const failed: QueuedVisit[] = [];
    let uploaded = 0;
    for (const v of list) {
      const res = await businessFetch(`/api/v1/practice/patients/${v.patientId}/treatments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v.body, clientRef: v.clientRef }),
      });
      if (res.ok && res.body?.success) { uploaded += 1; continue; }
      if (isNetworkFailure(res)) { keep.push(v); continue; }   // still offline — try later
      // The server refused it (e.g. patient deleted). Keep it so nothing is lost; show it to the vet.
      const f = { ...v, lastError: res.body?.message || `Error ${res.status}` };
      keep.push(f); failed.push(f);
    }
    await write(keep);
    return { uploaded, waiting: keep.length, failed };
  } finally { syncing = false; }
}

export async function discardQueuedVisit(clientRef: string): Promise<void> {
  await write((await pendingVisits()).filter((v) => v.clientRef !== clientRef));
}
