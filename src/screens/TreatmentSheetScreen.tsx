/**
 * TreatmentSheetScreen — the ward treatment sheet for one admitted patient.
 *
 * The doctor writes orders (drug / fluids / check / feeding, dose, route,
 * every N hours, once, or as needed). Each due time shows as Due, Overdue,
 * Given (with who and when) or Skipped (with the reason). The doctor or nursing
 * staff (nurse, vet technician, attendant — whoever the owner gives "Nursing
 * care") tick doses; only the doctor adds or stops orders.
 *
 * Follows vet records guidance: every dose shows drug, dose and route, and
 * the person who gave it is identified by their own login.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';
import { staffCan } from '../utils/businessSession';
import { dueTimes, slotStatus, stayCounts } from '../utils/treatmentSheet';

const ACCENT = '#0F766E';
const H = 3600000;
const KINDS = [
  { key: 'medication', label: 'Medicine', icon: '💊' }, { key: 'fluids', label: 'Fluids', icon: '💧' },
  { key: 'check', label: 'Check / monitoring', icon: '🩺' }, { key: 'feeding', label: 'Feeding', icon: '🍲' }, { key: 'other', label: 'Other', icon: '📋' },
];
const ROUTES = ['PO', 'IV', 'SC', 'IM', 'Topical', 'Eye', 'Ear', 'Rectal', 'Inhaled'];
const FREQS: { label: string; every: number | null; prn?: boolean }[] = [
  { label: 'Once', every: null }, { label: 'Every 1 h', every: 1 }, { label: 'Every 2 h', every: 2 }, { label: 'Every 4 h', every: 4 },
  { label: 'Every 6 h', every: 6 }, { label: 'Every 8 h', every: 8 }, { label: 'Every 12 h', every: 12 }, { label: 'Every 24 h', every: 24 },
  { label: 'As needed', every: null, prn: true },
];
const hm = (d: any) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayHm = (d: any) => { const x = new Date(d); const today = new Date().toDateString() === x.toDateString(); return (today ? '' : x.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ') + hm(x); };

export default function TreatmentSheetScreen({ route }: any) {
  const tr = useTr();
  const stayId = String(route?.params?.stayId || '');
  const [stay, setStay] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(new Date());
  const [orderOpen, setOrderOpen] = useState(false);
  const [slot, setSlot] = useState<{ order: any; dueAt: Date | null } | null>(null);
  const doctor = staffCan('clinical');
  const carer = doctor || staffCan('nursing');

  const load = useCallback(async () => {
    const res = await businessFetch('/api/v1/practice/hospitalizations?status=admitted', { method: 'GET' });
    if (res.ok) setStay((res.body?.data || []).find((s: any) => s._id === stayId) || null);
    setLoading(false); setRefreshing(false); setNow(new Date());
  }, [stayId]);
  useFocusEffect(useCallback(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]));
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);

  const counts = useMemo(() => (stay ? stayCounts(stay, now) : { overdue: 0, due: 0 }), [stay, now]);

  const stop = (o: any) => showAlert(tr('Stop this order?'), `${o.name}`, [
    { text: tr('Cancel'), style: 'cancel' },
    { text: tr('Stop'), style: 'destructive', onPress: async () => {
      const r = await businessFetch(`/api/v1/practice/hospitalizations/${stayId}/orders/${o._id}/stop`, { method: 'POST' });
      if (!r.ok) showAlert(tr('Could not stop'), r.body?.message || ''); load();
    } },
  ]);

  if (loading) return <View style={st.center}><ActivityIndicator color={ACCENT} /></View>;
  if (!stay) return <View style={st.center}><Text style={st.muted}>{tr('This patient is no longer in the ward.')}</Text></View>;

  const active = (stay.orders || []).filter((o: any) => !o.stoppedAt && !(o.endAt && new Date(o.endAt) < now));
  const ended = (stay.orders || []).filter((o: any) => !active.includes(o));

  const renderOrder = (o: any, isActive: boolean) => {
    const k = KINDS.find((x) => x.key === o.kind) || KINDS[0];
    const from = new Date(Math.max(new Date(o.startAt).getTime(), now.getTime() - 24 * H));
    const slots = dueTimes(o, from, new Date(now.getTime() + 12 * H));
    const prnDoses = (stay.doses || []).filter((d: any) => String(d.order) === String(o._id) && !d.dueAt).slice(-5);
    return (
      <View key={o._id} style={[st.card, !isActive && { opacity: 0.6 }]}>
        <View style={st.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={st.orderName}>{k.icon} {o.name}</Text>
            <Text style={st.orderMeta}>{[o.dose, o.route, o.prn ? tr('As needed') : o.everyHours ? tr('Every {n} h', { n: o.everyHours }) : tr('Once')].filter(Boolean).join(' · ')}</Text>
            {o.instructions ? <Text style={st.instr}>{o.instructions}</Text> : null}
            <Text style={st.by}>{tr('Ordered by {name}, {time}', { name: o.orderedByName || '—', time: dayHm(o.createdAt || o.startAt) })}{o.stoppedAt ? ` · ${tr('Stopped by {name}, {time}', { name: o.stoppedByName || '—', time: dayHm(o.stoppedAt) })}` : ''}</Text>
          </View>
          {doctor && isActive ? <TouchableOpacity onPress={() => stop(o)}><Text style={st.stop}>{tr('Stop')}</Text></TouchableOpacity> : null}
        </View>
        {o.prn ? (
          <View style={st.slots}>
            {prnDoses.map((d: any) => <Text key={d._id} style={[st.slot, st.sGiven]}>✓ {dayHm(d.at)} · {d.byName}</Text>)}
            {carer && isActive ? <TouchableOpacity onPress={() => setSlot({ order: o, dueAt: null })}><Text style={[st.slot, st.sDue]}>{tr('+ Give now')}</Text></TouchableOpacity> : null}
          </View>
        ) : (
          <View style={st.slots}>
            {slots.length === 0 ? <Text style={st.muted}>{tr('Nothing due in the next 12 hours')}</Text> : null}
            {slots.map((t) => {
              const s = slotStatus(o, t, stay.doses, now);
              const canTick = carer && isActive && !s.dose && t.getTime() - now.getTime() <= 60 * 60000;
              const style = s.state === 'given' ? st.sGiven : s.state === 'skipped' ? st.sSkipped : s.state === 'overdue' ? st.sOverdue : s.state === 'due' ? st.sDue : st.sUpcoming;
              const label = s.state === 'given' ? `✓ ${hm(t)} · ${s.dose.byName}` : s.state === 'skipped' ? `✗ ${hm(t)} · ${s.dose.byName}` : s.state === 'overdue' ? `${hm(t)} · ${tr('Overdue')}` : s.state === 'due' ? `${hm(t)} · ${tr('Due now')}` : dayHm(t);
              return (
                <Pressable key={t.toISOString()} disabled={!canTick && !s.dose} onPress={() => (s.dose ? showAlert(s.state === 'given' ? tr('Given') : tr('Skipped'), `${s.dose.byName} · ${dayHm(s.dose.at)}${s.dose.note ? `\n${s.dose.note}` : ''}`) : setSlot({ order: o, dueAt: t }))}>
                  <Text style={[st.slot, style]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#FAFAFA' }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
        <Text style={st.title}>{stay.patient?.name}{stay.patient?.species ? ` · ${tr(stay.patient.species)}` : ''}</Text>
        <Text style={st.muted}>{[stay.ward, stay.reason].filter(Boolean).join(' · ')}</Text>
        <View style={st.summary}>
          <Text style={[st.pill, counts.overdue ? st.sOverdue : st.sUpcoming]}>{tr('{n} overdue', { n: counts.overdue })}</Text>
          <Text style={[st.pill, counts.due ? st.sDue : st.sUpcoming]}>{tr('{n} due now', { n: counts.due })}</Text>
        </View>
        <Text style={st.legend}>{tr('Tap a time to record it as given or skipped. Your name and the time are saved.')}</Text>
        {doctor ? (
          <TouchableOpacity style={st.addBtn} onPress={() => setOrderOpen(true)}><Text style={st.addText}>{tr('+ Add treatment order')}</Text></TouchableOpacity>
        ) : null}
        {active.length === 0 ? <Text style={[st.muted, { marginTop: 12 }]}>{doctor ? tr('No orders yet. Add the medicines, fluids, checks and feeding for this patient.') : tr('The doctor has not written any orders yet.')}</Text> : null}
        {active.map((o: any) => renderOrder(o, true))}
        {ended.length ? <Text style={st.section}>{tr('Stopped or finished')}</Text> : null}
        {ended.map((o: any) => renderOrder(o, false))}
      </ScrollView>
      <OrderModal visible={orderOpen} stayId={stayId} onClose={() => setOrderOpen(false)} onSaved={load} />
      <DoseModal slot={slot} stayId={stayId} onClose={() => setSlot(null)} onSaved={load} />
    </View>
  );
}

function OrderModal({ visible, stayId, onClose, onSaved }: { visible: boolean; stayId: string; onClose: () => void; onSaved: () => void }) {
  const tr = useTr();
  const [kind, setKind] = useState('medication'); const [name, setName] = useState(''); const [dose, setDose] = useState('');
  const [route, setRoute] = useState(''); const [freq, setFreq] = useState(5); const [days, setDays] = useState(''); const [instr, setInstr] = useState('');
  const [startIn, setStartIn] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (visible) { setKind('medication'); setName(''); setDose(''); setRoute(''); setFreq(5); setDays(''); setInstr(''); setStartIn(''); setErr(null); } }, [visible]);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const f = FREQS[freq];
      const m = startIn.match(/^(\d{1,2}):(\d{2})$/);
      let startAt = new Date();
      if (m) { startAt = new Date(); startAt.setHours(Number(m[1]), Number(m[2]), 0, 0); if (startAt.getTime() < Date.now() - 12 * H) startAt = new Date(startAt.getTime() + 24 * H); }
      const res = await businessFetch(`/api/v1/practice/hospitalizations/${stayId}/orders`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, name, dose, route, everyHours: f.every, prn: !!f.prn, startAt: startAt.toISOString(), durationHours: days ? Number(days) * 24 : undefined, instructions: instr }),
      });
      if (res.ok) { onSaved(); onClose(); } else setErr(res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };
  const chip = (on: boolean, label: string, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} style={[st.chip, on && st.chipOn]}><Text style={[st.chipText, on && st.chipTextOn]}>{label}</Text></Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.backdrop}><View style={st.sheet}>
        <Text style={st.mTitle}>{tr('Treatment order')}</Text>
        <ScrollView style={{ maxHeight: 500 }} keyboardShouldPersistTaps="handled">
          <View style={st.chips}>{KINDS.map((k) => chip(kind === k.key, `${k.icon} ${tr(k.label)}`, () => setKind(k.key)))}</View>
          <Text style={st.label}>{tr('Drug or task')}</Text>
          <TextInput style={st.input} value={name} onChangeText={setName} placeholder={tr('e.g. Amoxicillin 250 mg tablets')} placeholderTextColor="#9CA3AF" />
          <Text style={st.label}>{tr('Dose / amount')}</Text>
          <TextInput style={st.input} value={dose} onChangeText={setDose} placeholder={tr('e.g. 1 tab, 3.5 ml, 60 ml/h')} placeholderTextColor="#9CA3AF" />
          <Text style={st.label}>{tr('Route')}</Text>
          <View style={st.chips}>{ROUTES.map((r) => chip(route === r, r, () => setRoute(route === r ? '' : r)))}</View>
          <Text style={st.label}>{tr('How often')}</Text>
          <View style={st.chips}>{FREQS.map((f, i) => chip(freq === i, tr(f.label), () => setFreq(i)))}</View>
          <Text style={st.label}>{tr('First dose at (HH:MM, empty = now)')}</Text>
          <TextInput style={st.input} value={startIn} onChangeText={setStartIn} placeholder="14:00" placeholderTextColor="#9CA3AF" />
          <Text style={st.label}>{tr('For how many days (empty = until stopped)')}</Text>
          <TextInput style={st.input} value={days} onChangeText={(v) => setDays(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" placeholderTextColor="#9CA3AF" />
          <Text style={st.label}>{tr('Instructions for the nurse / technician')}</Text>
          <TextInput style={[st.input, { minHeight: 50 }]} value={instr} onChangeText={setInstr} multiline maxLength={300} placeholder={tr('e.g. give with food; check IV line')} placeholderTextColor="#9CA3AF" />
        </ScrollView>
        {err ? <Text style={st.err}>{err}</Text> : null}
        <View style={st.row}>
          <TouchableOpacity onPress={onClose} style={st.ghost}><Text style={st.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
          <TouchableOpacity onPress={save} style={st.primary} disabled={busy || !name.trim()}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>{tr('Save order')}</Text>}</TouchableOpacity>
        </View>
      </View></View>
    </Modal>
  );
}

function DoseModal({ slot, stayId, onClose, onSaved }: { slot: { order: any; dueAt: Date | null } | null; stayId: string; onClose: () => void; onSaved: () => void }) {
  const tr = useTr();
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setNote(''); setErr(null); }, [slot]);
  const send = async (status: 'given' | 'skipped') => {
    if (!slot) return;
    setBusy(true); setErr(null);
    try {
      const res = await businessFetch(`/api/v1/practice/hospitalizations/${stayId}/doses`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: slot.order._id, dueAt: slot.dueAt ? slot.dueAt.toISOString() : null, status, note }),
      });
      if (res.ok) { onSaved(); onClose(); } else { setErr(res.body?.message || tr('Please try again.')); if (res.status === 409) onSaved(); }
    } finally { setBusy(false); }
  };
  const o = slot?.order;
  return (
    <Modal visible={!!slot} transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.backdrop}><View style={st.sheet}>
        <Text style={st.mTitle}>{o?.name}</Text>
        <Text style={st.orderMeta}>{[o?.dose, o?.route].filter(Boolean).join(' · ')}{slot?.dueAt ? ` · ${tr('due')} ${hm(slot.dueAt)}` : ''}</Text>
        {o?.instructions ? <Text style={st.instr}>{o.instructions}</Text> : null}
        <Text style={st.label}>{tr('Note (needed if skipped)')}</Text>
        <TextInput style={[st.input, { minHeight: 50 }]} value={note} onChangeText={setNote} multiline maxLength={300} placeholder={tr('e.g. vomited after dose; patient asleep; owner visiting')} placeholderTextColor="#9CA3AF" />
        {err ? <Text style={st.err}>{err}</Text> : null}
        <View style={st.row}>
          <TouchableOpacity onPress={onClose} style={st.ghost}><Text style={st.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => send('skipped')} style={[st.ghost, { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8 }]} disabled={busy}><Text style={st.ghostText}>{tr('Skipped')}</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => send('given')} style={st.primary} disabled={busy}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>{tr('✓ Given')}</Text>}</TouchableOpacity>
        </View>
      </View></View>
    </Modal>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 20, fontWeight: '800', color: '#111827' },
  muted: { color: '#6B7280', fontSize: 13 },
  summary: { flexDirection: 'row', gap: 8, marginTop: 10 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', fontWeight: '700', fontSize: 12 },
  legend: { color: '#6B7280', fontSize: 12, marginTop: 8 },
  addBtn: { backgroundColor: ACCENT, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 12 },
  addText: { color: '#fff', fontWeight: '800' },
  section: { marginTop: 18, fontWeight: '800', color: '#6B7280' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginTop: 10, borderWidth: 1, borderColor: '#E5E7EB' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  orderName: { fontSize: 15, fontWeight: '800', color: '#111827' },
  orderMeta: { color: '#374151', marginTop: 2 },
  instr: { color: '#92400E', backgroundColor: '#FEF3C7', borderRadius: 6, padding: 6, marginTop: 6, fontSize: 12 },
  by: { color: '#9CA3AF', fontSize: 11, marginTop: 4 },
  stop: { color: '#DC2626', fontWeight: '700' },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  slot: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, overflow: 'hidden', fontSize: 12, fontWeight: '600' },
  sGiven: { backgroundColor: '#DCFCE7', color: '#166534' }, sSkipped: { backgroundColor: '#F3F4F6', color: '#4B5563' },
  sOverdue: { backgroundColor: '#FEE2E2', color: '#B91C1C' }, sDue: { backgroundColor: '#FEF3C7', color: '#92400E' },
  sUpcoming: { backgroundColor: '#F9FAFB', color: '#6B7280', borderWidth: 1, borderColor: '#E5E7EB' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  mTitle: { fontSize: 17, fontWeight: '800', color: '#111827', marginBottom: 6 },
  label: { fontWeight: '700', color: '#374151', fontSize: 13, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, color: '#111827' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipOn: { backgroundColor: ACCENT, borderColor: ACCENT }, chipText: { color: '#374151', fontSize: 12 }, chipTextOn: { color: '#fff', fontWeight: '700' },
  err: { color: '#B91C1C', marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12 },
  ghost: { paddingHorizontal: 14, paddingVertical: 10 }, ghostText: { color: '#374151', fontWeight: '700' },
  primary: { backgroundColor: ACCENT, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8, alignItems: 'center', minWidth: 100 },
  primaryText: { color: '#fff', fontWeight: '800' },
});
