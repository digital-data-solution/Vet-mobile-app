/**
 * DiaryScreen — the clinic's appointment book, one day at a time.
 * Clinic visits, walk-ins, house calls (address, distance, call-out fee) and
 * farm visits; follow-ups due that day appear too. Tap a status to move a
 * booking along (booked → arrived → done, or no-show / cancelled).
 */
import { useTr } from '../i18n/tr';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator, Linking, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Dropdown from '../components/Dropdown';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { whatsAppLink } from '../utils/casePrint';
import { money } from '../utils/money';

const TEAL = '#0D9488';
const TYPES: [string, string][] = [['consultation', 'Consultation'], ['vaccination', 'Vaccination'], ['recheck', 'Re-check'],
  ['surgery', 'Surgery'], ['grooming', 'Grooming'], ['house_call', 'House call'], ['farm_visit', 'Farm visit'], ['other', 'Other']];
const TYPE_LABEL = Object.fromEntries(TYPES);
const STATUS: [string, string, string][] = [['booked', 'Booked', '#6B7280'], ['confirmed', 'Confirmed', '#2563EB'], ['arrived', 'Arrived', '#D97706'],
  ['done', 'Done', '#059669'], ['no_show', 'No-show', '#B91C1C'], ['cancelled', 'Cancelled', '#9CA3AF']];
const STATUS_COLOR = Object.fromEntries(STATUS.map(([k, , c]) => [k, c]));
const STATUS_LABEL = Object.fromEntries(STATUS.map(([k, l]) => [k, l]));

interface Appt {
  _id: string; start: string; durationMin: number; type: string; status: string; name?: string; phone?: string; petName?: string;
  reason?: string; address?: string; distanceKm?: number; callOutFee?: number; walkIn?: boolean; notes?: string;
  patient?: { _id: string; name: string; species?: string } | null;
}
interface PatientRow { _id: string; name: string; species?: string; client?: { name?: string; phone?: string } }

const dayStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const hhmm = (d: string) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const pad = (n: number) => String(n).padStart(2, '0');

export default function DiaryScreen({ navigation }: { navigation: any }) {
  const tr = useTr();
  const [day, setDay] = useState(dayStart(new Date()));
  const [appts, setAppts] = useState<Appt[]>([]);
  const [followUps, setFollowUps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState<PatientRow[]>([]);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appt | null>(null);
  const [fPatient, setFPatient] = useState(''); const [fName, setFName] = useState(''); const [fPhone, setFPhone] = useState('');
  const [fPet, setFPet] = useState(''); const [fTime, setFTime] = useState('09:00'); const [fDur, setFDur] = useState('30');
  const [fType, setFType] = useState('consultation'); const [fReason, setFReason] = useState(''); const [fAddress, setFAddress] = useState('');
  const [fKm, setFKm] = useState(''); const [fFee, setFFee] = useState(''); const [fWalkIn, setFWalkIn] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const from = day.toISOString(); const to = new Date(day.getTime() + 86400000).toISOString();
      const r = await businessFetch(`/api/v1/practice/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { method: 'GET' });
      if (r.ok) { setAppts(r.body?.data?.appointments || []); setFollowUps(r.body?.data?.followUps || []); }
    } finally { setLoading(false); }
  }, [day]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const loadPatients = async () => {
    if (patients.length) return;
    const r = await businessFetch('/api/v1/practice/patients', { method: 'GET' });
    if (r.ok) setPatients(r.body?.data || []);
  };
  const patientLabel = (p: PatientRow) => `${p.name}${p.species ? ` (${p.species})` : ''}${p.client?.name ? ` — ${p.client.name}` : ''}`;
  const patientOptions = useMemo(() => patients.map(patientLabel), [patients]);

  const openNew = (walkIn = false) => {
    loadPatients();
    const now = new Date();
    setEditing(null); setFPatient(''); setFName(''); setFPhone(''); setFPet(''); setFReason(''); setFAddress(''); setFKm(''); setFFee('');
    setFTime(walkIn ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : '09:00'); setFDur('30'); setFType('consultation'); setFWalkIn(walkIn);
    setOpen(true);
  };
  const openEdit = (a: Appt) => {
    loadPatients();
    const d = new Date(a.start);
    setEditing(a); setFPatient(''); setFName(a.name || ''); setFPhone(a.phone || ''); setFPet(a.petName || '');
    setFTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`); setFDur(String(a.durationMin || 30)); setFType(a.type);
    setFReason(a.reason || ''); setFAddress(a.address || ''); setFKm(a.distanceKm ? String(a.distanceKm) : ''); setFFee(a.callOutFee ? String(a.callOutFee) : '');
    setFWalkIn(!!a.walkIn); setOpen(true);
  };

  const save = async () => {
    const m = fTime.match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) { showAlert(tr("Time"), tr("Enter the time as HH:MM, e.g. 14:30.")); return; }
    const start = new Date(day); start.setHours(+m[1], +m[2], 0, 0);
    const picked = patients.find((p) => patientLabel(p) === fPatient);
    if (!picked && !fName.trim()) { showAlert(tr("Who is coming?"), tr("Pick a patient or type the owner’s name.")); return; }
    setSaving(true);
    try {
      const body = {
        start: start.toISOString(), durationMin: parseInt(fDur, 10) || 30, type: fType, reason: fReason, walkIn: fWalkIn,
        name: fName || undefined, phone: fPhone || undefined, petName: fPet || undefined,
        address: fAddress || undefined, distanceKm: fKm || undefined, callOutFee: fFee || undefined,
        ...(picked ? { patientId: picked._id } : {}), ...(fWalkIn && !editing ? { status: 'arrived' } : {}),
      };
      const r = editing
        ? await businessFetch(`/api/v1/practice/appointments/${editing._id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        : await businessFetch('/api/v1/practice/appointments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok && r.body?.success) { setOpen(false); load(); }
      else showAlert(tr("Could not save"), r.body?.message || 'Please try again.');
    } finally { setSaving(false); }
  };

  const setStatus = async (a: Appt, status: string) => {
    const r = await businessFetch(`/api/v1/practice/appointments/${a._id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (r.ok) setAppts((xs) => xs.map((x) => (x._id === a._id ? { ...x, status } : x)));
    else showAlert(tr("Error"), r.body?.message || 'Could not update.');
  };
  const remove = (a: Appt) => showAlert(tr("Delete booking?"), tr("Remove this appointment?"), [
    { text: tr("Cancel"), style: 'cancel' },
    { text: tr("Delete"), style: 'destructive', onPress: async () => {
      const r = await businessFetch(`/api/v1/practice/appointments/${a._id}`, { method: 'DELETE' });
      if (r.ok) load(); else showAlert(tr("Error"), r.body?.message || 'Could not delete.');
    } },
  ]);
  const confirmOnWhatsApp = (a: Appt) => {
    const when = new Date(a.start).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const what = TYPE_LABEL[a.type]?.toLowerCase() || 'appointment';
    const text = `Hello${a.name ? ` ${a.name}` : ''}, this is to confirm ${a.petName ? `${a.petName}'s ` : 'your '}${what} on ${when}${a.address ? ` at ${a.address}` : ''}. Reply YES to confirm or suggest another time.`;
    Linking.openURL(whatsAppLink(a.phone, text)).catch(() => {});
    if (a.status === 'booked') setStatus(a, 'confirmed');
  };

  const shift = (n: number) => setDay((d) => dayStart(new Date(d.getTime() + n * 86400000)));
  const isToday = day.getTime() === dayStart(new Date()).getTime();
  const counts = appts.reduce((c: Record<string, number>, a) => ({ ...c, [a.status]: (c[a.status] || 0) + 1 }), {});

  return (
    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
      <View style={styles.dayBar}>
        <TouchableOpacity onPress={() => shift(-1)}><Text style={styles.arrow}>‹</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setDay(dayStart(new Date()))}>
          <Text style={styles.dayText}>{day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          {!isToday ? <Text style={styles.todayLink}>{tr("Back to today")}</Text> : <Text style={styles.todayLink}>{tr("Today")}</Text>}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => shift(1)}><Text style={styles.arrow}>›</Text></TouchableOpacity>
      </View>
      <View style={styles.topActions}>
        <TouchableOpacity style={styles.primary} onPress={() => openNew(false)}><Text style={styles.primaryText}>{tr("+ Book")}</Text></TouchableOpacity>
        {isToday ? <TouchableOpacity style={styles.secondary} onPress={() => openNew(true)}><Text style={styles.secondaryText}>{tr("+ Walk-in now")}</Text></TouchableOpacity> : null}
      </View>
      {appts.length ? <Text style={styles.summary}>{tr('{a} booked · {b} done · {c} no-show', { a: appts.length, b: counts.done || 0, c: counts.no_show || 0 })}</Text> : null}

      {loading ? <ActivityIndicator color={TEAL} style={{ marginTop: 30 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
          {!appts.length && !followUps.length ? <Text style={styles.empty}>{tr("Nothing booked for this day.")}</Text> : null}
          {appts.map((a) => (
            <View key={a._id} style={[styles.card, { borderLeftColor: STATUS_COLOR[a.status] || TEAL }]}>
              <View style={styles.rowBetween}>
                <Text style={styles.time}>{hhmm(a.start)} · {a.durationMin} min{a.walkIn ? ' · walk-in' : ''}</Text>
                <Text style={[styles.pill, { color: STATUS_COLOR[a.status], borderColor: STATUS_COLOR[a.status] }]}>{STATUS_LABEL[a.status]}</Text>
              </View>
              <Text style={styles.title}>{TYPE_LABEL[a.type] || a.type}: {a.patient?.name || a.petName || 'Patient'}{a.patient?.species ? ` (${a.patient.species})` : ''}</Text>
              <Text style={styles.meta}>{[a.name, a.phone].filter(Boolean).join(' · ')}</Text>
              {a.reason ? <Text style={styles.meta}>{a.reason}</Text> : null}
              {a.address ? <Text style={styles.meta}>{a.address}{a.distanceKm ? ` · ${a.distanceKm} km` : ''}{a.callOutFee ? ` · call-out ${money(a.callOutFee)}` : ''}</Text> : null}
              <View style={styles.statusRow}>
                {STATUS.filter(([k]) => k !== a.status).map(([k, l, c]) => (
                  <TouchableOpacity key={k} style={[styles.mini, { borderColor: c }]} onPress={() => setStatus(a, k)}><Text style={[styles.miniText, { color: c }]}>{l}</Text></TouchableOpacity>
                ))}
              </View>
              <View style={styles.statusRow}>
                {a.phone ? <TouchableOpacity style={[styles.mini, { borderColor: '#25D366' }]} onPress={() => confirmOnWhatsApp(a)}><Text style={[styles.miniText, { color: '#128C7E' }]}>{tr("WhatsApp confirm")}</Text></TouchableOpacity> : null}
                {a.address ? <TouchableOpacity style={styles.mini} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.address!)}`)}><Text style={styles.miniText}>{tr("Map")}</Text></TouchableOpacity> : null}
                {a.patient?._id ? <TouchableOpacity style={styles.mini} onPress={() => navigation.navigate('PatientDetail', { patientId: a.patient!._id })}><Text style={styles.miniText}>{tr("Open patient")}</Text></TouchableOpacity> : null}
                <TouchableOpacity style={styles.mini} onPress={() => openEdit(a)}><Text style={styles.miniText}>{tr("Edit")}</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => remove(a)}><Text style={styles.del}>{tr("Delete")}</Text></TouchableOpacity>
              </View>
            </View>
          ))}
          {followUps.length ? <Text style={styles.section}>{tr("Follow-ups due this day")}</Text> : null}
          {followUps.map((f) => (
            <TouchableOpacity key={f._id} style={styles.fuCard} onPress={() => f.patient?._id && navigation.navigate('PatientDetail', { patientId: f.patient._id })}>
              <Text style={styles.title}>{f.patient?.name || 'Patient'}{f.reason ? ` — ${f.reason}` : ''}</Text>
              <Text style={styles.meta}>{[f.client?.name, f.client?.phone].filter(Boolean).join(' · ')}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <ScrollView style={styles.sheet} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{editing ? 'Edit booking' : fWalkIn ? 'Walk-in' : 'New booking'} · {day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</Text>
            <Dropdown label={tr("Existing patient (optional)")} value={fPatient} onChange={setFPatient} options={patientOptions} allowFreeText={false} placeholder={tr("Search patients")} />
            {!patients.find((p) => patientLabel(p) === fPatient) ? (
              <>
                <TextInput style={styles.input} placeholder={tr("Owner / farm name")} value={fName} onChangeText={setFName} />
                <TextInput style={styles.input} placeholder={tr("Phone (for WhatsApp)")} keyboardType="phone-pad" value={fPhone} onChangeText={setFPhone} />
                <TextInput style={styles.input} placeholder={tr("Pet / animals (e.g. Rex, 200 layers)")} value={fPet} onChangeText={setFPet} />
              </>
            ) : null}
            <View style={styles.row2}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder={tr("HH:MM")} value={fTime} onChangeText={setFTime} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder={tr("Minutes")} keyboardType="number-pad" value={fDur} onChangeText={setFDur} />
            </View>
            <View style={styles.chips}>
              {TYPES.map(([k, l]) => (
                <TouchableOpacity key={k} style={[styles.chip, fType === k && styles.chipOn]} onPress={() => setFType(k)}>
                  <Text style={[styles.chipText, fType === k && { color: '#fff' }]}>{l}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} placeholder={tr("Reason (e.g. vaccination, limping)")} value={fReason} onChangeText={setFReason} />
            {fType === 'house_call' || fType === 'farm_visit' ? (
              <>
                <TextInput style={styles.input} placeholder={tr("Address / landmark")} value={fAddress} onChangeText={setFAddress} />
                <View style={styles.row2}>
                  <TextInput style={[styles.input, { flex: 1 }]} placeholder={tr("Distance (km)")} keyboardType="decimal-pad" value={fKm} onChangeText={setFKm} />
                  <TextInput style={[styles.input, { flex: 1 }]} placeholder={tr("Call-out fee")} keyboardType="decimal-pad" value={fFee} onChangeText={setFFee} />
                </View>
              </>
            ) : null}
            <View style={styles.row2}>
              <TouchableOpacity style={styles.cancel} onPress={() => setOpen(false)}><Text style={styles.cancelText}>{tr("Cancel")}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.ok} onPress={save} disabled={saving}>
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.okText}>{tr("Save")}</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  dayBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  arrow: { fontSize: 32, color: TEAL, paddingHorizontal: 14, fontWeight: '700' },
  dayText: { fontSize: 16, fontWeight: '900', color: '#111827', textAlign: 'center' },
  todayLink: { fontSize: 12, color: TEAL, textAlign: 'center', fontWeight: '700' },
  topActions: { flexDirection: 'row', gap: 8, padding: 12, paddingBottom: 0 },
  primary: { backgroundColor: TEAL, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  primaryText: { color: '#fff', fontWeight: '800' },
  secondary: { borderWidth: 1, borderColor: TEAL, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  secondaryText: { color: TEAL, fontWeight: '800' },
  summary: { color: '#6B7280', fontSize: 12, paddingHorizontal: 16, paddingTop: 8 },
  empty: { textAlign: 'center', color: '#9CA3AF', marginTop: 30 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#EEF2F7', borderLeftWidth: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontWeight: '900', color: '#111827' },
  pill: { fontSize: 10, fontWeight: '900', borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  title: { fontWeight: '800', color: '#111827', marginTop: 4 },
  meta: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' },
  mini: { borderWidth: 1, borderColor: TEAL, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  miniText: { color: TEAL, fontWeight: '800', fontSize: 11 },
  del: { color: '#B91C1C', fontWeight: '700', fontSize: 12, marginLeft: 4 },
  section: { fontWeight: '900', color: TEAL, marginTop: 10, marginBottom: 6 },
  fuCard: { backgroundColor: '#F0FDFA', borderRadius: 10, padding: 10, marginBottom: 8 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '90%' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 11, fontSize: 15, marginBottom: 10 },
  row2: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: TEAL, borderColor: TEAL },
  chipText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  cancel: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#F3F4F6' },
  cancelText: { fontWeight: '700', color: '#374151' },
  ok: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: TEAL },
  okText: { color: '#fff', fontWeight: '800' },
});
