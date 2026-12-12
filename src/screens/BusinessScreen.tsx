/**
 * BusinessScreen.tsx — the Business Suite hub.
 *
 * Shows live status (products, low stock, today's takings), who's currently
 * ringing up sales (the active rep), and routes to Inventory, Record Sale,
 * Reports, Staff and the Audit Log. Reps sign themselves in here by PIN so
 * their name is stamped on everything they do.
 */
import AddToHomeScreen, { useHomeScreenApp } from '../components/AddToHomeScreen';
import { useTr } from '../i18n/tr';
import { Ionicons } from '@expo/vector-icons';
import LanguagePicker from '../components/LanguagePicker';
import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { money, setCurrencySymbol } from '../utils/money';
import { useAuth } from '../navigation';
import {
  ActiveRep, getActiveRep, loadActiveRep, setActiveRep,
  StaffAuth, getStaffSession, loadStaffSession, clearStaffSession,
} from '../utils/businessSession';
import { clearOfflineCacheForCurrentActor } from '../utils/offlineCache';

interface Status {
  productCount: number; freeProductLimit: number; atLimit: boolean; lowStockCount: number;
  staffCount: number; canAddStaff: boolean; addonActive: boolean; daysRemaining: number;
  today: { count: number; total: number };
  planLabel?: string; planTier?: string; maxProducts?: number | null;
  canStartTrial?: boolean; onSelfTrial?: boolean;
}
interface Staff { _id: string; name: string; role: string; }
interface Props { navigation: any; }

export default function BusinessScreen({ navigation }: Props) {
  const tr = useTr();
  useHomeScreenApp('/business.webmanifest', tr('Business Suite'), '#4338CA');
  const [loading, setLoading] = useState(true);
  const [status, setStatus]   = useState<Status | null>(null);
  const [startingTrial, setStartingTrial] = useState(false);
  const [rep, setRep]         = useState<ActiveRep | null>(null);
  const [staffAuth, setStaffAuth] = useState<StaffAuth | null>(null);

  const [switchOpen, setSwitchOpen] = useState(false);
  const [staff, setStaff]           = useState<Staff[]>([]);
  const [selStaff, setSelStaff]     = useState<Staff | null>(null);
  const [pin, setPin]               = useState('');
  const [verifying, setVerifying]   = useState(false);
  const [openDept, setOpenDept]     = useState<string | null>(null);

  const [labCounts, setLabCounts] = useState({ waiting: 0, ready: 0, requests: 0, wardDue: 0, ownerUpdates: 0 });
  const load = useCallback(async () => {
    try {
      await loadStaffSession();
      setStaffAuth(getStaffSession()?.staff ?? null);
      await loadActiveRep();
      setRep(getActiveRep());
      // Hydrate the business's currency first so amounts render in ₦ / SR / $ etc.
      const [res, prof] = await Promise.all([
        businessFetch('/api/v1/business/status', { method: 'GET' }),
        businessFetch('/api/v1/business/reports/business-profile', { method: 'GET' }).catch(() => null),
      ]);
      const sym = prof?.ok ? (prof.body?.data?.profile?.currencySymbol || prof.body?.data?.currencySymbol) : null;
      if (sym) setCurrencySymbol(sym);
      if (res.ok && res.body?.data) setStatus(res.body.data);
      // Lab queue / results-ready counts for the department badges (clinics only;
      // a 403 just means this login or business has no lab access).
      Promise.all([
        businessFetch('/api/v1/practice/lab-queue', { method: 'GET' }).catch(() => null),
        businessFetch('/api/v1/practice/lab-alerts', { method: 'GET' }).catch(() => null),
        businessFetch('/api/v1/practice/booking-requests', { method: 'GET' }).catch(() => null),
        businessFetch('/api/v1/practice/ward/due', { method: 'GET' }).catch(() => null),
        businessFetch('/api/v1/practice/owner-updates', { method: 'GET' }).catch(() => null),
      ]).then(([q, a, b, w, o]) => setLabCounts({
        waiting: q?.ok ? (q.body?.data || []).length : 0,
        ready: a?.ok ? (a.body?.data || []).length : 0,
        requests: b?.ok ? (b.body?.open || 0) : 0,
        wardDue: w?.ok ? (w.body?.data?.overdue || 0) + (w.body?.data?.due || 0) : 0,
        ownerUpdates: o?.ok ? (o.body?.newCount || 0) : 0,
      })).catch(() => {});
      if (!res.ok && res.status === 403) showAlert('Not available', res.body?.message || 'The Business Suite is for shops, vets and kennels.');
    } catch {
      showAlert(tr("Error"), tr("Could not load your business dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openSwitch = async () => {
    setSwitchOpen(true);
    const res = await businessFetch('/api/v1/business/staff', { method: 'GET' });
    if (res.ok && res.body?.data) setStaff(res.body.data.filter((s: any) => s.isActive));
  };

  const verifyPin = async () => {
    if (!selStaff || !pin) return;
    setVerifying(true);
    try {
      const res = await businessFetch('/api/v1/business/staff/verify-pin', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffId: selStaff._id, pin }),
      });
      if (res.ok && res.body?.data) {
        await setActiveRep(res.body.data);
        setRep(res.body.data);
        setSwitchOpen(false); setSelStaff(null); setPin('');
      } else {
        showAlert(tr("Incorrect PIN"), res.body?.message || 'Please try again.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const signOutRep = async () => { await setActiveRep(null); setRep(null); };

  const staffLogout = () => {
    showAlert(tr("Log out?"), tr("You will need your username and password to sign back in."), [
      { text: tr("Cancel"), style: 'cancel' },
      { text: tr("Log out"), style: 'destructive', onPress: async () => {
        await clearOfflineCacheForCurrentActor();
        await clearStaffSession();
      } },
    ]);
  };

  // Permission-scoped visibility. In owner mode (no staff session) everything shows.
  // A trial-link session is the owner of its demo business, not a staff member.
  const { businessOnly, signOut } = useAuth();
  const isTrial = !!staffAuth?.trial;
  const isDemo = !!staffAuth?.demo;
  const leaveDemo = async (to: string) => { await clearStaffSession(); if (typeof window !== 'undefined' && window.location) window.location.href = to; };
  const isStaff = !!staffAuth && !isTrial;
  const trialDays = staffAuth?.trialExpiresAt ? Math.max(0, Math.ceil((new Date(staffAuth.trialExpiresAt).getTime() - Date.now()) / 86400000)) : 0;
  const perms   = staffAuth?.permissions;
  const can = (key: keyof NonNullable<typeof perms>) => !isStaff || !!perms?.[key];

  // ── Clinic departments (reception → consultation → lab → … → settings) ──
  type DeptItem = { icon: string; title: string; desc: string; route: string; params?: any; show?: boolean; badge?: number };
  const records = !isStaff || !!perms?.reception || !!perms?.clinical || !!perms?.lab || !!perms?.nursing;
  const nursingOk = !isStaff || !!perms?.nursing || !!perms?.clinical;
  const clinicalOk = !isStaff || !!perms?.clinical;
  const receptionOk = !isStaff || !!perms?.reception;
  const frontOrVet = receptionOk || clinicalOk;
  const labOk = !isStaff || !!perms?.lab || !!perms?.clinical;
  const low = status?.lowStockCount || 0;
  const allDepts: { key: string; icon: string; title: string; items: DeptItem[]; badge?: number }[] = [
    { key: 'reception', icon: 'person-add-outline', title: 'Reception', badge: labCounts.requests, items: [
      { icon: 'git-network-outline', title: 'Patient flow', desc: 'Check in arrivals; see who is waiting, with the doctor, at the lab or ready to pay', route: 'FlowBoard', show: records && (frontOrVet || nursingOk) },
      { icon: 'calendar-outline', title: 'Appointments', desc: 'Bookings, walk-ins and house calls', route: 'Diary', show: frontOrVet },
      { icon: 'mail-unread-outline', title: 'Booking requests', desc: 'Visits owners asked for from their pet link', route: 'BookingRequests', show: records && frontOrVet, badge: labCounts.requests },
      { icon: 'paw-outline', title: 'Clients & patients', desc: 'Register owners and their animals, find a record', route: 'PracticeRecords', show: receptionOk },
      { icon: 'notifications-outline', title: 'Reminders', desc: 'Vaccines, deworming, re-checks due', route: 'Reminders', show: frontOrVet },
    ] },
    { key: 'consult', icon: 'medkit-outline', title: 'Consultation', badge: labCounts.ready + labCounts.ownerUpdates, items: [
      { icon: 'chatbubble-ellipses-outline', title: 'Owner updates', desc: 'How pets are doing at home: notes and photos owners send from their pet link', route: 'OwnerUpdates', show: records && (clinicalOk || nursingOk), badge: labCounts.ownerUpdates },
      { icon: 'git-network-outline', title: 'Patient flow', desc: 'Your waiting list, lab results ready, ward and checkout', route: 'FlowBoard', show: records && clinicalOk, badge: labCounts.ready },
      { icon: 'document-text-outline', title: 'Patient records', desc: 'History, examination, diagnosis, treatment and prescriptions', route: 'PracticeRecords', show: clinicalOk },
      { icon: 'shield-checkmark-outline', title: 'Vaccinations due', desc: 'Vaccines, deworming, re-checks due', route: 'Reminders', show: clinicalOk },
      { icon: 'pricetags-outline', title: 'Fee list', desc: 'Your prices for services', route: 'FeeList', show: !isStaff },
    ] },
    { key: 'lab', icon: 'flask-outline', title: 'Laboratory', badge: labCounts.waiting, items: [
      { icon: 'list-outline', title: 'Lab queue', desc: 'Tests the doctors have requested, urgent first', route: 'LabQueue', show: labOk, badge: labCounts.waiting },
      { icon: 'flask-outline', title: 'Lab results', desc: 'Open a patient to add or view lab results', route: 'PracticeRecords', show: labOk },
      { icon: 'clipboard-outline', title: 'Tests & procedures', desc: 'Blood tests, skin scrapes, blood pressure and other procedures', route: 'Clinical', params: { tab: 'procedures' }, show: labOk },
    ] },
    { key: 'imaging', icon: 'scan-outline', title: 'Imaging', items: [
      { icon: 'images-outline', title: 'Imaging requests', desc: 'X-rays and scans the doctors requested; attach the images', route: 'LabQueue', show: labOk },
      { icon: 'scan-outline', title: 'X-ray & ultrasound', desc: 'Record imaging findings', route: 'Clinical', params: { tab: 'procedures' }, show: labOk },
    ] },
    { key: 'pharmacy', icon: 'cube-outline', title: 'Pharmacy & Store', badge: low, items: [
      { icon: 'cube-outline', title: 'Inventory', desc: 'Products, stock levels, restock', route: 'Inventory', show: can('manageInventory'), badge: low },
      { icon: 'cart-outline', title: 'Reorder & supplier orders', desc: 'What is running low, suggested amounts, orders sent and received', route: 'Reorder', show: can('manageInventory'), badge: low },
      { icon: 'medical-outline', title: 'Use in clinic', desc: 'Drugs, IV fluids, cotton wool… taken from the store for treatment', route: 'ClinicUse', show: can('sell') },
      { icon: 'storefront-outline', title: 'Store report', desc: 'What came in, sold, used in clinic, damaged or missing', route: 'StoreReport', show: can('viewReports') },
      { icon: 'lock-closed-outline', title: 'Controlled-Drug Register', desc: 'Ketamine, diazepam, tramadol… running balance & who', route: 'ControlledRegister', show: can('viewReports') },
      { icon: 'search-outline', title: 'Audit Log', desc: 'Every stock move, who did it, when', route: 'AuditLog', show: !isStaff || !!perms?.adjustStock || !!perms?.manageInventory },
    ] },
    { key: 'ward', icon: 'bed-outline', title: 'Ward', badge: labCounts.wardDue, items: [
      { icon: 'bed-outline', title: 'Admissions & treatment sheets', desc: 'Admit, treatment sheet (doses due, given, overdue), care notes, discharge', badge: labCounts.wardDue, route: 'Clinical', params: { tab: 'ward' }, show: clinicalOk || nursingOk },
    ] },
    { key: 'surgery', icon: 'cut-outline', title: 'Surgery', items: [
      { icon: 'cut-outline', title: 'Surgery records', desc: 'Soft tissue, orthopaedic, dental, sterilisation', route: 'Clinical', params: { tab: 'surgery' }, show: clinicalOk },
    ] },
    { key: 'grooming', icon: 'water-outline', title: 'Grooming & Boarding', items: [
      { icon: 'water-outline', title: 'Grooming', desc: 'Grooming records and notes', route: 'Clinical', params: { tab: 'grooming' }, show: clinicalOk },
      { icon: 'calendar-outline', title: 'Boarding bookings', desc: 'Book stays in the diary', route: 'Diary', show: receptionOk },
    ] },
    { key: 'billing', icon: 'card-outline', title: 'Billing & Sales', items: [
      { icon: 'receipt-outline', title: 'Record a Sale', desc: 'Ring up items — stock updates instantly', route: 'RecordSale', show: can('sell') },
      { icon: 'wallet-outline', title: 'Unpaid bills', desc: 'Balances owed by clients', route: 'Outstanding', show: receptionOk },
      { icon: 'today-outline', title: 'Day Close & Reports', desc: 'Balance the till, close each day, monthly CSV', route: 'DayReport', show: can('viewReports') },
    ] },
    { key: 'reports', icon: 'bar-chart-outline', title: 'Reports', items: [
      { icon: 'bar-chart-outline', title: 'Sales & Reports', desc: 'Revenue, profit, per-rep breakdown', route: 'SalesReport', show: can('viewReports') },
      { icon: 'storefront-outline', title: 'Store report', desc: 'What came in, sold, used in clinic, damaged or missing', route: 'StoreReport', show: can('viewReports') },
    ] },
    { key: 'staff', icon: 'people-outline', title: 'Staff', items: [
      { icon: 'people-outline', title: 'Staff & logins', desc: 'Add staff, set logins & permissions', route: 'Staff', show: can('manageStaff') },
    ] },
    { key: 'settings', icon: 'settings-outline', title: 'Settings', items: [
      { icon: 'settings-outline', title: 'Settings', desc: 'Tax, logo, currency, language, PIN & more', route: 'ReceiptSettings', show: !isStaff },
      { icon: 'star-outline', title: 'Upgrade / Renew', desc: 'Plans and renewal', route: 'BusinessUpgrade', show: !isStaff },
    ] },
  ];
  const depts = allDepts
    .map((d) => ({ ...d, items: d.items.filter((i) => i.show !== false) }))
    .filter((d) => d.items.length > 0);
  const current = depts.find((d) => d.key === openDept) || null;
  const go = (it: DeptItem) => navigation.navigate(it.route, it.params);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#4338CA" /></View>;

  const Tile = ({ icon, title, desc, onPress, badge }: any) => (
    <Pressable style={styles.tile} onPress={onPress}>
      <View style={styles.tileIconBox}><Ionicons name={icon} size={20} color={ACCENT} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.tileTitle}>{title}</Text>
        <Text style={styles.tileDesc}>{desc}</Text>
      </View>
      {badge > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View> : <Text style={styles.tileArrow}>›</Text>}
    </Pressable>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {!isDemo ? <AddToHomeScreen storageKey="business" title={tr('Put the Business Suite on your phone')} text={tr('Add it to your home screen: it opens straight into your clinic, like an app. No app store needed.')} /> : null}
      {isDemo ? (
        <View style={styles.trialBar}>
          <Text style={styles.trialTitle}>{tr("Demo clinic · {name}", { name: staffAuth?.name || '' })}</Text>
          <Text style={styles.trialText}>{tr("Made-up sample data, cleared every day. Other visitors may be trying it at the same time. You see only what this role is allowed to see.")}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
            <Pressable onPress={() => leaveDemo(staffAuth?.demoCountry === 'SA' ? '/demo/sa' : staffAuth?.demoCountry === 'GH' ? '/demo/gh' : '/demo')}>
              <Text style={{ color: '#065F46', fontWeight: '700', textDecorationLine: 'underline', fontSize: 12 }}>{tr("Switch role")}</Text>
            </Pressable>
            <Pressable onPress={() => leaveDemo('/business-suite')}>
              <Text style={{ color: '#065F46', fontWeight: '700', textDecorationLine: 'underline', fontSize: 12 }}>{tr("Start my own clinic")}</Text>
            </Pressable>
          </View>
        </View>
      ) : status?.canStartTrial ? (
        <View style={[styles.trialBar, { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }]}>
          <Text style={[styles.trialTitle, { color: '#3730A3' }]}>{tr('Start your 30-day free trial')}</Text>
          <Text style={[styles.trialText, { color: '#3730A3' }]}>{tr('Use the full clinic system free for 30 days: records, lab, ward, stock, bills and staff logins. No card needed.')}</Text>
          <Pressable
            disabled={startingTrial}
            onPress={async () => {
              setStartingTrial(true);
              const r = await businessFetch('/api/v1/business/trial/self', { method: 'POST', body: JSON.stringify({}) });
              setStartingTrial(false);
              if (r.ok) { showAlert(tr('Your free trial has started'), tr('You have 30 days of the full clinic system. Start with Reception: add a client and their animal.')); load(); }
              else showAlert(tr('Could not start the trial'), r.body?.message || tr('Please try again.'));
            }}
            style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: '#4338CA', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10, opacity: startingTrial ? 0.6 : 1 }}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>{startingTrial ? tr('Starting…') : tr('Start free trial')}</Text>
          </Pressable>
        </View>
      ) : status?.onSelfTrial ? (
        <View style={styles.trialBar}>
          <Text style={styles.trialTitle}>{tr(status.daysRemaining === 1 ? 'Free trial · {n} day left' : 'Free trial · {n} days left', { n: status.daysRemaining })}</Text>
          <Text style={styles.trialText}>{tr("This is your own clinic space. Start with Reception: add a client and their animal, then open the patient to record visits, vaccines and lab results. Only your team can see what you add. Questions? Message Xpress Vet on WhatsApp.")}</Text>
        </View>
      ) : isTrial ? (
        <View style={styles.trialBar}>
          <Text style={styles.trialTitle}>{tr(trialDays === 1 ? 'Free trial · {n} day left' : 'Free trial · {n} days left', { n: trialDays })}</Text>
          <Text style={styles.trialText}>{tr("This is your own clinic space. Start with Reception: add a client and their animal, then open the patient to record visits, vaccines and lab results. Only your team can see what you add. Questions? Message Xpress Vet on WhatsApp.")}</Text>
          <Pressable onPress={() => clearStaffSession()} style={{ marginTop: 6, alignSelf: 'flex-start' }}>
            <Text style={{ color: '#065F46', fontWeight: '700', textDecorationLine: 'underline', fontSize: 12 }}>{tr("Exit trial")}</Text>
          </Pressable>
        </View>
      ) : null}
      {businessOnly ? (
        <Pressable onPress={() => signOut()} style={{ alignSelf: 'flex-end', marginBottom: 8 }}>
          <Text style={{ color: '#6B7280', fontWeight: '700' }}>{tr("Sign out")}</Text>
        </Pressable>
      ) : null}
      <View style={styles.langCard}><LanguagePicker /></View>
      {/* Signed-in bar: staff mode (own device) vs owner mode (shared device + PIN switch) */}
      {isStaff ? (
        <View style={styles.repBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.repLabel}>{tr("Signed in as")}{staffAuth?.businessName ? ` · ${staffAuth.businessName}` : ''}</Text>
            <Text style={styles.repName}>{staffAuth?.name}{staffAuth?.role ? ` · ${tr(staffAuth.role === 'manager' ? 'Manager' : 'Staff')}` : ''}</Text>
          </View>
          <TouchableOpacity style={styles.repBtnGhost} onPress={staffLogout}><Text style={styles.repBtnGhostText}>{tr("Log out")}</Text></TouchableOpacity>
        </View>
      ) : (
        <View style={styles.repBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.repLabel}>{tr("Selling as")}</Text>
            <Text style={styles.repName}>{rep ? rep.name : tr('Owner')}</Text>
          </View>
          <TouchableOpacity style={styles.repBtn} onPress={openSwitch}><Text style={styles.repBtnText}>{tr("Switch")}</Text></TouchableOpacity>
          {rep && <TouchableOpacity style={styles.repBtnGhost} onPress={signOutRep}><Text style={styles.repBtnGhostText}>{tr("Owner")}</Text></TouchableOpacity>}
        </View>
      )}

      {/* Today */}
      {status && (!isStaff || !!perms?.viewReports || !!perms?.sell) && (
        <View style={styles.statCard}>
          <Text style={styles.statBig}>{money(status.today.total)}</Text>
          <Text style={styles.statSub}>{tr(status.today.count === 1 ? '{n} sale today' : '{n} sales today', { n: status.today.count })}</Text>
          <View style={styles.statRow}>
            {status.planLabel && <Text style={[styles.statChip, styles.statPlan]}>{tr(status.planLabel)}</Text>}
            <Text style={styles.statChip}>{tr('{n} products', { n: `${status.productCount}${status.maxProducts ? `/${status.maxProducts}` : ''}` })}</Text>
            {status.lowStockCount > 0 && <Text style={[styles.statChip, styles.statWarn]}>{tr('{n} low', { n: status.lowStockCount })}</Text>}
          </View>
        </View>
      )}

      {!isStaff && status && !status.addonActive && (
        <Pressable style={styles.upBanner} onPress={() => navigation.navigate('BusinessUpgrade')}>
          <Text style={styles.upBannerText}>
            Free plan: {status.productCount}/{status.freeProductLimit} products. Upgrade for unlimited stock + sales reps →
          </Text>
        </Pressable>
      )}

      {/* Clinic departments: one icon per department, its sections inside */}
      <View style={styles.deptGrid}>
        {depts.map((d) => (
          <TouchableOpacity key={d.key} style={[styles.dept, openDept === d.key && styles.deptOn]} activeOpacity={0.85}
            onPress={() => (d.items.length === 1 ? go(d.items[0]) : setOpenDept(openDept === d.key ? null : d.key))}>
            <View style={[styles.deptIconBox, openDept === d.key && styles.deptIconBoxOn]}><Ionicons name={d.icon as any} size={24} color={openDept === d.key ? '#fff' : ACCENT} /></View>
            <Text style={[styles.deptTitle, openDept === d.key && styles.deptTitleOn]} numberOfLines={2}>{tr(d.title)}</Text>
            {d.badge ? <View style={styles.deptBadge}><Text style={styles.badgeText}>{d.badge}</Text></View> : null}
          </TouchableOpacity>
        ))}
      </View>
      {current && (
        <View style={styles.deptPanel}>
          <Text style={styles.deptPanelTitle}>{tr(current.title)}</Text>
          {current.items.map((it) => (
            <Tile key={it.title} icon={it.icon} title={tr(it.title)} desc={tr(it.desc)} badge={it.badge || 0} onPress={() => go(it)} />
          ))}
        </View>
      )}

      {/* Rep switch modal */}
      <Modal visible={switchOpen} transparent animationType="slide" onRequestClose={() => setSwitchOpen(false)}>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{selStaff ? tr('Enter PIN for {name}', { name: selStaff.name }) : tr('Who is selling?')}</Text>
            {!selStaff ? (
              <>
                {staff.length === 0 && <Text style={styles.modalHint}>{tr("No reps yet. Add them under Sales Reps.")}</Text>}
                {staff.map((s) => (
                  <TouchableOpacity key={s._id} style={styles.staffRow} onPress={() => setSelStaff(s)}>
                    <Text style={styles.staffName}>{s.name}</Text>
                    <Text style={styles.staffRole}>{s.role}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={styles.modalCancel} onPress={() => setSwitchOpen(false)}><Text style={styles.modalCancelText}>{tr("Close")}</Text></TouchableOpacity>
              </>
            ) : (
              <>
                <TextInput
                  style={styles.pinInput} value={pin} onChangeText={setPin}
                  keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="••••" placeholderTextColor="#9CA3AF" autoFocus
                />
                <TouchableOpacity style={styles.modalBtn} onPress={verifyPin} disabled={verifying}>
                  {verifying ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalBtnText}>{tr("Sign In")}</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalCancel} onPress={() => { setSelStaff(null); setPin(''); }}><Text style={styles.modalCancelText}>{tr("Back")}</Text></TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const ACCENT = '#0F766E';
const styles = StyleSheet.create({
  langCard: { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  trialBar: { backgroundColor: '#ECFDF5', borderColor: '#10B981', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  trialTitle: { fontWeight: '800', color: '#065F46', fontSize: 15 },
  trialText: { color: '#065F46', fontSize: 12, marginTop: 4 },
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  content:   { padding: 16, paddingBottom: 40 },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },

  repBar:  { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#E4E4E7' },
  repLabel:{ fontSize: 11, color: '#71717A', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  repName: { fontSize: 16, fontWeight: '700', color: '#18181B', marginTop: 2 },
  repBtn:  { backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D4D4D8' },
  repBtnText: { color: '#18181B', fontWeight: '600', fontSize: 13 },
  repBtnGhost: { paddingHorizontal: 10, paddingVertical: 8, marginLeft: 6 },
  repBtnGhostText: { color: '#0F766E', fontWeight: '600', fontSize: 13 },

  statCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 14, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center' },
  statBig:  { fontSize: 34, fontWeight: '900', color: '#111827' },
  statSub:  { fontSize: 13, color: '#6B7280', marginTop: 2 },
  statRow:  { flexDirection: 'row', gap: 8, marginTop: 12 },
  statChip: { backgroundColor: '#F3F4F6', color: '#374151', fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, overflow: 'hidden' },
  statWarn: { backgroundColor: '#FEF3C7', color: '#92400E' },
  statPlan: { backgroundColor: '#EEF2FF', color: '#4338CA' },

  upBanner: { backgroundColor: '#FEF9C3', borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#FDE68A' },
  upBannerText: { color: '#854D0E', fontSize: 13, fontWeight: '600', lineHeight: 18 },

  deptGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, marginBottom: 4 },
  dept: { width: '30.3%', marginHorizontal: '1.5%', marginBottom: 10, backgroundColor: '#fff', borderRadius: 10, paddingVertical: 16, paddingHorizontal: 6, alignItems: 'center', borderWidth: 1, borderColor: '#E4E4E7', minHeight: 100 },
  deptOn: { borderColor: ACCENT },
  deptIconBox: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#F0FDFA', alignItems: 'center', justifyContent: 'center' },
  deptIconBoxOn: { backgroundColor: ACCENT },
  deptTitle: { fontSize: 12.5, fontWeight: '600', color: '#18181B', marginTop: 9, textAlign: 'center', letterSpacing: 0.1 },
  deptTitleOn: { color: ACCENT },
  deptBadge: { position: 'absolute', top: 6, right: 6, backgroundColor: '#D97706', minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  deptPanel: { backgroundColor: '#FAFAFA', borderRadius: 10, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#E4E4E7' },
  deptPanelTitle: { fontSize: 12, fontWeight: '700', color: '#71717A', marginBottom: 10, marginLeft: 2, textTransform: 'uppercase', letterSpacing: 0.8 },
  tile: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#E4E4E7' },
  tileIconBox: { width: 36, height: 36, borderRadius: 8, backgroundColor: '#F0FDFA', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  tileIcon: { fontSize: 24, marginRight: 14 },
  tileTitle: { fontSize: 15, fontWeight: '600', color: '#18181B' },
  tileDesc:  { fontSize: 12.5, color: '#71717A', marginTop: 2 },
  tileArrow: { fontSize: 22, color: '#A1A1AA', fontWeight: '400', marginLeft: 8 },
  badge: { backgroundColor: '#F59E0B', minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 12 },

  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 34 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#111827', marginBottom: 14 },
  modalHint: { fontSize: 13, color: '#6B7280', marginBottom: 10 },
  staffRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  staffName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  staffRole: { fontSize: 12, color: '#6B7280', textTransform: 'capitalize' },
  pinInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12, padding: 16, fontSize: 24, textAlign: 'center', letterSpacing: 8, color: '#111827', marginBottom: 14 },
  modalBtn: { backgroundColor: '#4338CA', borderRadius: 12, padding: 15, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  modalCancel: { padding: 14, alignItems: 'center' },
  modalCancelText: { color: '#6B7280', fontWeight: '700' },
});
