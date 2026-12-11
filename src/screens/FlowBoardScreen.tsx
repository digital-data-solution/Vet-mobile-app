// ─────────────────────────────────────────────────────────────────────────────
// Patient flow board — who is waiting, with the doctor, at the lab, in the
// ward, or ready to pay, with how long each has been at that step. Refreshes
// itself so reception, doctors and the lab all see the same floor.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';
import { staffCan } from '../utils/businessSession';
import LabRequestModal from '../components/LabRequestModal';
import TriageModal, { Triage, triageLine } from '../components/TriageModal';

const ACCENT = '#0F766E';
type Stage = 'waiting' | 'in_consult' | 'at_lab' | 'in_ward' | 'ready_to_pay' | 'done';
const STAGES: { key: Stage; label: string; icon: any }[] = [
  { key: 'waiting', label: 'Waiting', icon: 'time-outline' },
  { key: 'in_consult', label: 'With the doctor', icon: 'medkit-outline' },
  { key: 'at_lab', label: 'At the lab', icon: 'flask-outline' },
  { key: 'in_ward', label: 'In the ward', icon: 'bed-outline' },
  { key: 'ready_to_pay', label: 'Ready to pay', icon: 'card-outline' },
];
interface Card {
  _id: string; flowStage: Stage; priority: 'normal' | 'urgent'; stageAt: string; checkedInAt: string; reason?: string;
  name?: string; petName?: string; seenByName?: string; start?: string; walkIn?: boolean;
  patient?: { _id: string; name: string; species?: string; breed?: string; allergies?: string } | null;
  lab?: { waiting: number; ready: number };
  triage?: Triage | null;
}

const todayRange = () => {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(a.getTime() + 86400000);
  return `from=${encodeURIComponent(a.toISOString())}&to=${encodeURIComponent(b.toISOString())}`;
};
const mins = (since?: string, now = Date.now()) => (since ? Math.max(0, Math.floor((now - new Date(since).getTime()) / 60000)) : 0);

export default function FlowBoardScreen({ navigation }: any) {
  const tr = useTr();
  const [board, setBoard] = useState<{ active: Card[]; finished: Card[]; expected: Card[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [labFor, setLabFor] = useState<{ _id: string; name: string } | null>(null);
  const [triageFor, setTriageFor] = useState<Card | null>(null);
  const timer = useRef<any>(null);

  const doctor = staffCan('clinical');
  const front = staffCan('reception');
  const canMove = doctor || front;
  const canOpenRecord = staffCan('reception') || staffCan('clinical') || staffCan('lab') || staffCan('nursing');
  const canTriage = doctor || staffCan('nursing');

  const load = useCallback(async () => {
    const res = await businessFetch(`/api/v1/practice/flow?${todayRange()}`, { method: 'GET' });
    if (res.ok) setBoard(res.body?.data || null);
    setLoading(false); setRefreshing(false); setNow(Date.now());
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    timer.current = setInterval(load, 20000);
    return () => clearInterval(timer.current);
  }, [load]));
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);

  const move = async (c: Card, stage: Stage) => {
    setBusyId(c._id);
    try {
      const res = await businessFetch(`/api/v1/practice/flow/${c._id}/stage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stage }),
      });
      if (!res.ok) showAlert(tr('Could not move'), res.body?.message || tr('Please try again.'));
      await load();
    } finally { setBusyId(null); }
  };
  const toggleUrgent = async (c: Card) => {
    await businessFetch(`/api/v1/practice/flow/${c._id}/stage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: c.flowStage, priority: c.priority === 'urgent' ? 'normal' : 'urgent' }),
    });
    load();
  };

  const byStage = useMemo(() => {
    const m: Record<string, Card[]> = {};
    for (const s of STAGES) m[s.key] = [];
    for (const c of board?.active || []) (m[c.flowStage] = m[c.flowStage] || []).push(c);
    // Urgent first, then longest waiting.
    for (const k of Object.keys(m)) m[k].sort((a, b) => (a.priority === b.priority ? new Date(a.stageAt).getTime() - new Date(b.stageAt).getTime() : a.priority === 'urgent' ? -1 : 1));
    return m;
  }, [board]);

  const actions = (c: Card): { label: string; onPress: () => void; primary?: boolean }[] => {
    const a: { label: string; onPress: () => void; primary?: boolean }[] = [];
    const pet = c.patient ? { _id: c.patient._id, name: c.patient.name } : null;
    if (canTriage && ['waiting', 'in_consult', 'in_ward'].includes(c.flowStage)) a.push({ label: c.triage ? tr('Edit vitals') : tr('Take vitals'), onPress: () => setTriageFor(c), primary: c.flowStage === 'waiting' && !c.triage && !doctor });
    if (c.flowStage === 'waiting' && doctor) a.push({ label: tr('Start consult'), onPress: () => move(c, 'in_consult'), primary: true });
    if (c.flowStage === 'in_consult' && doctor) {
      if (pet) a.push({ label: tr('Request lab'), onPress: () => setLabFor(pet) });
      a.push({ label: tr('Admit to ward'), onPress: () => move(c, 'in_ward') });
      a.push({ label: tr('Ready to pay'), onPress: () => move(c, 'ready_to_pay'), primary: true });
    }
    if (c.flowStage === 'at_lab' && doctor) a.push({ label: tr('Back to doctor'), onPress: () => move(c, 'in_consult') });
    if (c.flowStage === 'in_ward' && doctor) {
      a.push({ label: tr('Back to doctor'), onPress: () => move(c, 'in_consult') });
      a.push({ label: tr('Discharge → pay'), onPress: () => move(c, 'ready_to_pay'), primary: true });
    }
    if (c.flowStage === 'ready_to_pay' && front) a.push({ label: tr('Paid · close visit'), onPress: () => move(c, 'done'), primary: true });
    if (pet && canOpenRecord) a.push({ label: tr('Open record'), onPress: () => navigation.navigate('PatientDetail', { patientId: pet._id }) });
    return a;
  };

  const renderCard = (c: Card) => {
    const m = mins(c.stageAt, now);
    const long = c.flowStage === 'waiting' ? m >= 30 : m >= 60;
    return (
      <View key={c._id} style={[s.card, c.priority === 'urgent' && s.cardUrgent]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.pet}>{c.patient?.name || c.petName || tr('Patient')}<Text style={s.species}>{c.patient?.species ? `  ${tr(c.patient.species)}` : ''}</Text></Text>
            <Text style={s.meta}>{[c.name, c.reason].filter(Boolean).join(' · ') || ' '}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[s.timer, long && { color: '#B45309' }]}>{tr('{n} min', { n: m })}</Text>
            {canMove ? (
              <TouchableOpacity onPress={() => toggleUrgent(c)}>
                <Text style={[s.badge, c.priority === 'urgent' ? s.badgeUrgent : s.badgeQuiet]}>{c.priority === 'urgent' ? tr('Urgent') : tr('Mark urgent')}</Text>
              </TouchableOpacity>
            ) : c.priority === 'urgent' ? <Text style={[s.badge, s.badgeUrgent]}>{tr('Urgent')}</Text> : null}
          </View>
        </View>
        {c.patient?.allergies ? <Text style={s.allergy}>{tr('Alert')}: {c.patient.allergies}</Text> : null}
        {c.triage ? <Text style={s.vitals}>🩺 {triageLine(c.triage, tr)}{c.triage.byName ? ` — ${c.triage.byName}${c.triage.at ? ' ' + new Date(c.triage.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}` : ''}{c.triage.notes ? `\n“${c.triage.notes}”` : ''}</Text> : c.flowStage === 'waiting' ? <Text style={s.tagQuiet}>{tr('Vitals not taken yet')}</Text> : null}
        <View style={s.tags}>
          {c.lab?.waiting ? <Text style={s.tag}>{tr('{n} test(s) at the lab', { n: c.lab.waiting })}</Text> : null}
          {c.lab?.ready ? <Text style={[s.tag, s.tagReady]}>{tr('Lab results ready')}</Text> : null}
          {c.seenByName ? <Text style={s.tagQuiet}>{c.seenByName}</Text> : null}
          {c.walkIn ? <Text style={s.tagQuiet}>{tr('Walk-in')}</Text> : null}
        </View>
        <View style={s.actions}>
          {busyId === c._id ? <ActivityIndicator color={ACCENT} /> : actions(c).map((x) => (
            <TouchableOpacity key={x.label} style={[s.btn, x.primary && s.btnPrimary]} onPress={x.onPress}>
              <Text style={[s.btnText, x.primary && s.btnTextPrimary]}>{x.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  if (loading) return <View style={s.center}><ActivityIndicator color={ACCENT} /></View>;
  const total = board?.active.length || 0;

  return (
    <View style={{ flex: 1, backgroundColor: '#FAFAFA' }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
        <View style={s.summary}>
          {STAGES.map((st) => (
            <View key={st.key} style={s.sumItem}>
              <Text style={s.sumNum}>{byStage[st.key]?.length || 0}</Text>
              <Text style={s.sumLabel}>{tr(st.label)}</Text>
            </View>
          ))}
        </View>
        {canMove ? (
          <TouchableOpacity style={s.checkIn} onPress={() => setCheckInOpen(true)}>
            <Ionicons name="log-in-outline" size={18} color="#fff" />
            <Text style={s.checkInText}>{tr('Check in a patient')}</Text>
            {board?.expected.length ? <Text style={s.checkInCount}>{tr('{n} booked today', { n: board.expected.length })}</Text> : null}
          </TouchableOpacity>
        ) : null}

        {total === 0 ? <Text style={s.empty}>{tr('No patients on the floor right now. Check in an arrival to start the board.')}</Text> : null}

        {STAGES.map((st) => (byStage[st.key]?.length ? (
          <View key={st.key} style={{ marginTop: 14 }}>
            <View style={s.sectionHead}>
              <Ionicons name={st.icon} size={16} color={ACCENT} />
              <Text style={s.sectionTitle}>{tr(st.label)}</Text>
              <Text style={s.sectionCount}>{byStage[st.key].length}</Text>
            </View>
            {byStage[st.key].map(renderCard)}
          </View>
        ) : null))}

        {board?.finished.length ? (
          <View style={{ marginTop: 18 }}>
            <Text style={s.finishedTitle}>{tr('Finished today')} · {board.finished.length}</Text>
            {board.finished.slice(0, 20).map((c) => (
              <Text key={c._id} style={s.finishedRow}>{c.patient?.name || c.petName} · {new Date(c.stageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <CheckInSheet visible={checkInOpen} expected={board?.expected || []} onClose={() => setCheckInOpen(false)} onDone={() => { setCheckInOpen(false); load(); }} />
      <LabRequestModal patient={labFor} visible={!!labFor} onClose={() => setLabFor(null)} onSent={load} />
      <TriageModal card={triageFor} visible={!!triageFor} onClose={() => setTriageFor(null)} onSaved={load} />
    </View>
  );
}

function CheckInSheet({ visible, expected, onClose, onDone }: { visible: boolean; expected: Card[]; onClose: () => void; onDone: () => void }) {
  const tr = useTr();
  const [patients, setPatients] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [reason, setReason] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setQ(''); setReason(''); setUrgent(false);
    businessFetch('/api/v1/practice/patients', { method: 'GET' }).then((r) => { if (r.ok) setPatients(r.body?.data || []); });
  }, [visible]);

  const send = async (body: any) => {
    setBusy(true);
    try {
      const res = await businessFetch('/api/v1/practice/flow/check-in', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, priority: urgent ? 'urgent' : 'normal' }),
      });
      if (res.ok) onDone(); else showAlert(tr('Could not check in'), res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };

  const list = patients.filter((p) => !q.trim() || `${p.name} ${p.species || ''} ${p.client?.name || ''}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 50);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Text style={s.sheetTitle}>{tr('Check in a patient')}</Text>
          <View style={s.urgentRow}>
            <Text style={s.pickName}>{tr('Urgent (seen first)')}</Text>
            <Switch value={urgent} onValueChange={setUrgent} trackColor={{ true: '#DC2626' }} />
          </View>
          {expected.length ? (
            <>
              <Text style={s.sheetSub}>{tr('Booked today')}</Text>
              {expected.map((a) => (
                <TouchableOpacity key={a._id} style={s.pickRow} disabled={busy} onPress={() => send({ appointmentId: a._id })}>
                  <Text style={s.pickName}>{a.patient?.name || a.petName || a.name}</Text>
                  <Text style={s.pickMeta}>{[a.start ? new Date(a.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null, a.name, a.reason].filter(Boolean).join(' · ')}</Text>
                </TouchableOpacity>
              ))}
            </>
          ) : null}
          <Text style={s.sheetSub}>{tr('Walk-in')}</Text>
          <TextInput style={s.input} placeholder={tr('Reason for visit (optional)')} placeholderTextColor="#A1A1AA" value={reason} onChangeText={setReason} />
          <TextInput style={s.input} placeholder={tr('Search patient or owner…')} placeholderTextColor="#A1A1AA" value={q} onChangeText={setQ} />
          <FlatList
            data={list}
            keyExtractor={(p) => p._id}
            style={{ maxHeight: 260 }}
            renderItem={({ item }) => (
              <TouchableOpacity style={s.pickRow} disabled={busy} onPress={() => send({ patientId: item._id, reason })}>
                <Text style={s.pickName}>{item.name}</Text>
                <Text style={s.pickMeta}>{[item.species, item.client?.name].filter(Boolean).join(' · ')}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={<Text style={s.empty}>{tr('No patients found. Register the client and animal in Reception first.')}</Text>}
          />
          {busy ? <ActivityIndicator color={ACCENT} style={{ marginTop: 8 }} /> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  vitals: { color: '#065F46', backgroundColor: '#ECFDF5', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, marginTop: 6, fontSize: 12 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  summary: { flexDirection: 'row', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 12, paddingVertical: 12 },
  sumItem: { flex: 1, alignItems: 'center' },
  sumNum: { fontSize: 20, fontWeight: '700', color: '#18181B' },
  sumLabel: { fontSize: 11, color: '#71717A', marginTop: 2, textAlign: 'center' },
  checkIn: { flexDirection: 'row', alignItems: 'center', backgroundColor: ACCENT, borderRadius: 10, padding: 13, marginTop: 12, gap: 8 },
  checkInText: { color: '#fff', fontWeight: '600', fontSize: 15, flex: 1 },
  checkInCount: { color: '#CCFBF1', fontSize: 12 },
  empty: { color: '#71717A', fontSize: 13, marginTop: 16, textAlign: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#18181B', flex: 1 },
  sectionCount: { fontSize: 12, color: '#71717A' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 12, padding: 12, marginBottom: 8 },
  cardUrgent: { borderColor: '#FCA5A5', borderLeftWidth: 4, borderLeftColor: '#DC2626' },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start' },
  pet: { fontSize: 15, fontWeight: '700', color: '#18181B' },
  species: { fontSize: 12, fontWeight: '400', color: '#71717A' },
  meta: { fontSize: 12, color: '#52525B', marginTop: 2 },
  timer: { fontSize: 13, fontWeight: '600', color: '#18181B' },
  badge: { fontSize: 11, marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  badgeUrgent: { color: '#fff', backgroundColor: '#DC2626' },
  badgeQuiet: { color: '#71717A', borderWidth: 1, borderColor: '#E4E4E7' },
  allergy: { fontSize: 12, color: '#B91C1C', marginTop: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tag: { fontSize: 11, color: '#0F766E', backgroundColor: '#F0FDFA', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tagReady: { color: '#fff', backgroundColor: ACCENT },
  tagQuiet: { fontSize: 11, color: '#71717A' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  btn: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  btnPrimary: { backgroundColor: ACCENT, borderColor: ACCENT },
  btnText: { fontSize: 12, fontWeight: '600', color: '#18181B' },
  btnTextPrimary: { color: '#fff' },
  finishedTitle: { fontSize: 13, fontWeight: '600', color: '#52525B', marginBottom: 6 },
  finishedRow: { fontSize: 12, color: '#71717A', paddingVertical: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '90%' },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: '#18181B', marginBottom: 8 },
  sheetSub: { fontSize: 12, fontWeight: '600', color: '#71717A', marginTop: 12, marginBottom: 4, textTransform: 'uppercase' },
  urgentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 6, fontSize: 14, color: '#18181B' },
  pickRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F4F4F5' },
  pickName: { fontSize: 14, fontWeight: '600', color: '#18181B' },
  pickMeta: { fontSize: 12, color: '#71717A', marginTop: 1 },
});
