/**
 * PracticeRecordsScreen.tsx
 *
 * Vet's "virtual clinic" dashboard: patient/plan status, what's due soon
 * (vaccinations + follow-ups across all patients), and the client list
 * (tap a client -> ClientDetailScreen -> patients -> PatientDetailScreen).
 */

import { staffCan } from '../utils/businessSession';
import { useTr } from '../i18n/tr';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { pendingVisits, syncVisits, discardQueuedVisit, type QueuedVisit } from '../utils/visitQueue';

interface Status {
  patientCount: number;
  freePatientLimit: number;
  atLimit: boolean;
  addonActive: boolean;
  includedInBusinessSuite?: boolean;
  daysRemaining: number;
  planLabel?: string;
  planTier?: string;
  maxPatients?: number | null;
}
interface DueItem { patient?: { name?: string }; vaccineName?: string; reason?: string; nextDueDate?: string; followUpDate?: string; }
interface Client { _id: string; name: string; phone?: string; email?: string; emailRemindersEnabled?: boolean; }

interface Props { navigation: any; }

const TEAL = '#0D9488';

export default function PracticeRecordsScreen({ navigation }: Props) {
  const tr = useTr();
  const { t } = useTranslation();
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus]         = useState<Status | null>(null);
  const [dueVaccinations, setDueVaccinations] = useState<DueItem[]>([]);
  const [dueFollowUps, setDueFollowUps]       = useState<DueItem[]>([]);
  const [clients, setClients]       = useState<Client[]>([]);
  const [search, setSearch]         = useState('');

  const [addOpen, setAddOpen]       = useState(false);
  const [name, setName]             = useState('');
  const [phone, setPhone]           = useState('');
  const [email, setEmail]           = useState('');
  const [address, setAddress]       = useState('');
  const [remindersOn, setRemindersOn] = useState(false);
  const [saving, setSaving]         = useState(false);

  const load = useCallback(async (q?: string) => {
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      const [statusRes, dueRes, clientsRes] = await Promise.all([
        businessFetch('/api/v1/practice/status', { method: 'GET' }),
        businessFetch('/api/v1/practice/due-soon', { method: 'GET' }),
        businessFetch(`/api/v1/practice/clients${qs}`, { method: 'GET' }),
      ]);
      if (statusRes.ok && statusRes.body?.data) setStatus(statusRes.body.data);
      else if (statusRes.status === 403) {
        showAlert(tr("Not Available"), statusRes.body?.message || t('practice.vetsOnly'));
        navigation.goBack();
        return;
      }
      if (dueRes.ok && dueRes.body?.data) {
        setDueVaccinations(dueRes.body.data.vaccinations || []);
        setDueFollowUps(dueRes.body.data.followUps || []);
      }
      if (clientsRes.ok && clientsRes.body?.data) setClients(clientsRes.body.data);
    } catch {
      showAlert(tr("Error"), 'Could not load Practice Records. Pull to refresh.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [navigation]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Upload visits recorded offline (farm / house calls) whenever this opens.
  const [queued, setQueued] = useState<QueuedVisit[]>([]);
  const runSync = useCallback(async () => {
    const before = await pendingVisits();
    if (!before.length) { setQueued([]); return; }
    const r = await syncVisits();
    setQueued(await pendingVisits());
    if (r.uploaded) showAlert(tr("Uploaded"), `${r.uploaded} visit${r.uploaded === 1 ? '' : 's'} recorded offline ${r.uploaded === 1 ? 'is' : 'are'} now saved.`);
  }, []);
  useFocusEffect(useCallback(() => { runSync(); }, [runSync]));
  const discard = (v: QueuedVisit) => showAlert(tr("Discard this visit?"), `The offline visit for ${v.patientName} could not be uploaded (${v.lastError}). Discard it?`, [
    { text: tr("Keep"), style: 'cancel' },
    { text: tr("Discard"), style: 'destructive', onPress: async () => { await discardQueuedVisit(v.clientRef); setQueued(await pendingVisits()); } },
  ]);

  const onSearch = (text: string) => {
    setSearch(text);
    load(text);
  };

  const openAdd = () => {
    setName(''); setPhone(''); setEmail(''); setAddress(''); setRemindersOn(false);
    setAddOpen(true);
  };

  const submitAdd = async () => {
    if (!name.trim()) { showAlert(tr("Name required"), t('practice.nameRequired')); return; }
    if (remindersOn && !email.trim()) {
      showAlert(tr("Email needed"), t('practice.emailNeeded'));
      return;
    }
    setSaving(true);
    try {
      const res = await businessFetch('/api/v1/practice/clients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), phone, email, address, emailRemindersEnabled: remindersOn }),
      });
      if (res.ok && res.body?.success) {
        setAddOpen(false);
        await load(search);
      } else {
        showAlert(tr("Error"), res.body?.message || 'Could not add client.');
      }
    } catch {
      showAlert(tr("Error"), 'Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  }

  const dueCount = dueVaccinations.length + dueFollowUps.length;

  return (
    <>
    <FlatList
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(search); }} />}
      ListHeaderComponent={
        <>
          {/* Status */}
          {staffCan('owner') ? <TouchableOpacity style={styles.statusCard} onPress={() => navigation.navigate(status?.includedInBusinessSuite ? 'BusinessUpgrade' : 'PracticeUpgrade')} activeOpacity={0.85}>
            <View style={{ flex: 1 }}>
              <Text style={styles.statusTitle}>
                {status?.planLabel ? `${tr(status.planLabel)}: ` : ''}
                {status?.maxPatients == null && status?.addonActive
                  ? t('practice.unlimited')
                  : t('practice.patients', { count: status?.patientCount ?? 0, limit: status?.maxPatients ?? status?.freePatientLimit ?? 5 })}
              </Text>
              <Text style={styles.statusText}>
                {status?.includedInBusinessSuite
                  ? tr('Included in your Business Suite plan · {n} days left', { n: status.daysRemaining })
                  : status?.addonActive
                  ? t('practice.daysRemaining', { count: status.daysRemaining })
                  : status?.atLimit ? t('practice.freeLimitReached') : t('practice.seePlans')}
              </Text>
            </View>
            <Text style={styles.statusArrow}>›</Text>
          </TouchableOpacity> : null}

          {queued.length > 0 && (
            <View style={styles.queueCard}>
              <Text style={styles.queueTitle}>{tr('{n} visit(s) saved on this phone, waiting to upload', { n: queued.length })}</Text>
              {queued.map((v) => (
                <Text key={v.clientRef} style={styles.queueRow} onPress={v.lastError ? () => discard(v) : undefined}>
                  • {v.patientName} — {new Date(v.queuedAt).toLocaleString('en-GB')}{v.lastError ? `  ${v.lastError} (tap)` : ''}
                </Text>
              ))}
              <TouchableOpacity onPress={runSync}><Text style={styles.queueBtn}>{tr("Try upload now")}</Text></TouchableOpacity>
            </View>
          )}

          {/* Clinic tools — diary, reminders, money */}
          <View style={styles.toolGrid}>
            {[
              ['calendar-outline', 'Diary', 'Appointments, walk-ins, house calls', 'Diary', staffCan('reception') || staffCan('clinical')],
              ['notifications-outline', 'Reminders', 'Vaccines, deworming, re-checks due', 'Reminders', staffCan('reception') || staffCan('clinical')],
              ['wallet-outline', 'Unpaid bills', 'Balances owed by clients', 'Outstanding', staffCan('reception')],
              ['pricetags-outline', 'Fee list', 'Your prices for services', 'FeeList', staffCan('owner')],
            ].filter((x) => x[4]).map(([icon, title, desc, route]: any) => (
              <TouchableOpacity key={route} style={styles.tool} onPress={() => navigation.navigate(route)} activeOpacity={0.85}>
                <Ionicons name={icon as any} size={22} color="#0F766E" style={styles.toolIcon} />
                <Text style={styles.toolTitle}>{tr(title)}</Text>
                <Text style={styles.toolDesc}>{tr(desc)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Hospital tools — wards, surgery, grooming, procedures */}
          {staffCan('clinical') ? <TouchableOpacity style={styles.clinicalCard} onPress={() => navigation.navigate('Clinical')} activeOpacity={0.85}>
            <Ionicons name="bed-outline" size={24} color="#0F766E" style={styles.clinicalIcon} />
            <View style={{ flex: 1 }}>
              <Text style={styles.clinicalTitle}>{tr("Ward · Surgery · Grooming · Procedures")}</Text>
              <Text style={styles.clinicalText}>{tr("Admit patients, log daily care, record surgeries, grooming, X-rays & more")}</Text>
            </View>
            <Text style={styles.statusArrow}>›</Text>
          </TouchableOpacity> : null}

          {/* Due soon */}
          {dueCount > 0 && (
            <View style={styles.dueCard}>
              <Text style={styles.dueTitle}>{t('practice.dueSoon', { count: dueCount })}</Text>
              {dueVaccinations.slice(0, 5).map((v, i) => (
                <Text key={`v${i}`} style={styles.dueRow}>{v.patient?.name || t('practice.patient')} — {v.vaccineName}</Text>
              ))}
              {dueFollowUps.slice(0, 5).map((f, i) => (
                <Text key={`f${i}`} style={styles.dueRow}>{f.patient?.name || t('practice.patient')} — {f.reason || t('practice.followUp')}</Text>
              ))}
            </View>
          )}

          {/* Clients header */}
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>{t('practice.clients')}</Text>
            {staffCan('reception') ? <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
              <Text style={styles.addBtnText}>{t('practice.addClient')}</Text>
            </TouchableOpacity> : null}
          </View>
          <TextInput style={styles.search} placeholder={t('practice.searchClients')} value={search} onChangeText={onSearch} />
        </>
      }
      data={clients}
      keyExtractor={(c) => c._id}
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.clientRow}
          onPress={() => navigation.navigate('ClientDetail', { clientId: item._id, client: item })}
          activeOpacity={0.8}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.clientName}>{item.name}</Text>
            <Text style={styles.clientMeta}>{item.phone || item.email || t('practice.noContact')}</Text>
          </View>
          <Text style={styles.clientArrow}>›</Text>
        </TouchableOpacity>
      )}
      ListEmptyComponent={<Text style={styles.empty}>{t('practice.noClients')}</Text>}
    />

    <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{t('practice.addClientTitle')}</Text>
          <TextInput style={styles.input} placeholder={t('practice.clientName')} value={name} onChangeText={setName} />
          <TextInput style={styles.input} placeholder={t('common.phone')} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <TextInput style={styles.input} placeholder={t('common.email')} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
          <TextInput style={styles.input} placeholder={t('practice.addressOpt')} value={address} onChangeText={setAddress} />

          <View style={styles.reminderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.reminderLabel}>{t('practice.sendReminders')}</Text>
              <Text style={styles.reminderSub}>{t('practice.remindersConsent')}</Text>
            </View>
            <Switch value={remindersOn} onValueChange={setRemindersOn} trackColor={{ true: TEAL }} />
          </View>

          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddOpen(false)}>
              <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={saving} onPress={submitAdd}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>{t('practice.addClientTitle')}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },

  statusCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0FDFA', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#99F6E4' },
  statusTitle: { fontSize: 16, fontWeight: '800', color: '#0F766E' },
  statusText:  { fontSize: 13, color: '#0F766E', marginTop: 3 },
  statusArrow: { fontSize: 26, color: TEAL, fontWeight: '900' },

  queueCard: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FCD34D', borderRadius: 14, padding: 12, marginBottom: 14 },
  queueTitle: { fontWeight: '800', color: '#92400E', marginBottom: 4 },
  queueRow: { color: '#92400E', fontSize: 12, marginTop: 2 },
  queueBtn: { color: TEAL, fontWeight: '800', marginTop: 8 },
  toolGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  tool: { width: '48%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  toolIcon: { marginBottom: 2 },
  toolTitle: { fontWeight: '900', color: '#111827', marginTop: 4 },
  toolDesc: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  clinicalCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ECFEFF', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#A5F3FC' },
  clinicalIcon: { fontSize: 24, marginRight: 12 },
  clinicalTitle: { fontSize: 15, fontWeight: '800', color: '#0E7490' },
  clinicalText: { fontSize: 12, color: '#0E7490', marginTop: 3 },

  dueCard: { backgroundColor: '#FFFBEB', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#FCD34D' },
  dueTitle: { fontSize: 14, fontWeight: '800', color: '#92400E', marginBottom: 8 },
  dueRow: { fontSize: 13, color: '#92400E', marginBottom: 4 },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  addBtn: { backgroundColor: TEAL, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },

  search: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 12, backgroundColor: '#fff' },

  clientRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#EEF2F7' },
  clientName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  clientMeta: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  clientArrow: { fontSize: 22, color: '#9CA3AF' },

  empty: { color: '#9CA3AF', fontSize: 14, textAlign: 'center', paddingVertical: 24 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 14 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, fontSize: 15, marginBottom: 12, minHeight: 46 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 10, padding: 12, marginBottom: 8, gap: 10 },
  reminderLabel: { fontSize: 13, fontWeight: '700', color: '#111827' },
  reminderSub: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#F3F4F6' },
  cancelBtnText: { color: '#374151', fontWeight: '700' },
  confirmBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: TEAL },
  confirmBtnText: { color: '#fff', fontWeight: '800' },
});
