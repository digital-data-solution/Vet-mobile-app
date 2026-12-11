/**
 * businessSession.ts
 *
 * Holds the currently "signed-in" sales rep for the Business Suite on a shared
 * shop device. The device is authenticated as the OWNER's account; reps switch
 * themselves in by PIN (verified server-side via /business/staff/verify-pin).
 * Whoever is active here gets stamped onto every sale and stock movement, which
 * is the whole point of the theft-attribution story.
 *
 * Kept in memory + AsyncStorage so it survives a screen change but is easy to
 * clear. null == the owner is acting directly.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ActiveRep { _id: string; name: string; role?: string; }

const KEY = 'business_active_rep';
let current: ActiveRep | null = null;
let loaded = false;
type Listener = (rep: ActiveRep | null) => void;
const listeners = new Set<Listener>();

export async function loadActiveRep(): Promise<ActiveRep | null> {
  if (loaded) return current;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    current = raw ? JSON.parse(raw) : null;
  } catch {
    current = null;
  }
  loaded = true;
  return current;
}

export function getActiveRep(): ActiveRep | null {
  return current;
}

export async function setActiveRep(rep: ActiveRep | null): Promise<void> {
  current = rep;
  loaded = true;
  try {
    if (rep) await AsyncStorage.setItem(KEY, JSON.stringify(rep));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    /* non-fatal */
  }
  listeners.forEach((l) => l(current));
}

/** staffId to send with a sale/stock action — undefined means "owner acting". */
export function activeStaffId(): string | undefined {
  return current?._id || undefined;
}

export function subscribeActiveRep(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

// ─────────────────────────────────────────────────────────────────────────────
// STAFF AUTH SESSION (hybrid logins)
//
// Separate from the shared-device PIN switcher above. This is an individual
// staff member logging in on THEIR OWN phone with a username + password. When a
// staff session is present, business API calls carry the scoped staff token
// (see businessFetch in api/client.ts) INSTEAD of the owner's Supabase token,
// and the Business UI is scoped to the staff member's permissions.
// ─────────────────────────────────────────────────────────────────────────────

export interface StaffPermissions {
  sell:            boolean;
  viewReports:     boolean;
  manageInventory: boolean;
  adjustStock:     boolean;
  manageStaff:     boolean;
  dispense:        boolean;
  // Practice Records / hospital-flow roles
  reception?:      boolean;
  clinical?:       boolean;
  lab?:            boolean;
  nursing?:        boolean;        // nursing care: vitals before the doctor, ward notes, treatment sheet
}

export interface StaffAuth {
  id:            string;
  name:          string;
  role?:         string;
  permissions:   StaffPermissions;
  ownerId?:      string;
  businessName?: string;
  trial?:        boolean;        // no-password trial link: acts as the owner
  trialExpiresAt?: string;
  demo?:         boolean;        // shared demo clinic (sample data, refilled daily)
  demoRole?:     string;         // owner | reception | vet | lab | cashier
  demoCountry?:  string;         // NG | SA
}

export interface StaffSession {
  staffToken: string;
  staff:      StaffAuth;
}

const STAFF_KEY = 'business_staff_session';
let staffSession: StaffSession | null = null;
let staffLoaded = false;
type StaffListener = (s: StaffSession | null) => void;
const staffListeners = new Set<StaffListener>();

export async function loadStaffSession(): Promise<StaffSession | null> {
  if (staffLoaded) return staffSession;
  try {
    const raw = await AsyncStorage.getItem(STAFF_KEY);
    staffSession = raw ? JSON.parse(raw) : null;
  } catch {
    staffSession = null;
  }
  staffLoaded = true;
  return staffSession;
}

export function getStaffSession(): StaffSession | null {
  return staffSession;
}

/** The scoped staff token for Authorization: Bearer, or undefined for owner mode. */
export function getStaffToken(): string | undefined {
  return staffSession?.staffToken || undefined;
}

export async function setStaffSession(s: StaffSession | null): Promise<void> {
  staffSession = s;
  staffLoaded = true;
  try {
    if (s) await AsyncStorage.setItem(STAFF_KEY, JSON.stringify(s));
    else await AsyncStorage.removeItem(STAFF_KEY);
  } catch {
    /* non-fatal */
  }
  staffListeners.forEach((l) => l(staffSession));
}

export async function clearStaffSession(): Promise<void> {
  await setStaffSession(null);
}

export function subscribeStaffSession(l: StaffListener): () => void {
  staffListeners.add(l);
  return () => staffListeners.delete(l);
}

/**
 * Role check for screens. The owner (and a trial owner) can do everything; a
 * staff member only sees the steps the owner switched on for them. The server
 * enforces the same rules — this just hides buttons that would be refused.
 */
export function staffCan(perm: 'reception' | 'clinical' | 'lab' | 'nursing' | 'sell' | 'viewReports' | 'manageInventory' | 'manageStaff' | 'owner'): boolean {
  const s = staffSession?.staff as any;
  if (!s || s.trial) return true;
  if (perm === 'owner') return false;
  return !!s.permissions?.[perm];
}
