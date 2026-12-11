/**
 * TriageModal — weight + vital signs taken BEFORE the doctor (front desk, nurse
 * / vet tech, or the doctor). Saved on the patient's flow-board card; the
 * doctor's new visit record pre-fills from it.
 *
 * Fields follow the MSD Veterinary Manual's triage parameters (attitude,
 * breathing, heart rate, mucous membranes, capillary refill, temperature, pain).
 * Out-of-range values are only FLAGGED, never blocked: reference ranges differ
 * between textbooks and young, stressed or exercised animals differ too.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { useTr } from '../i18n/tr';
import { NORMAL_VITALS, SPECIES_ALIASES } from '../constants/clinicalOptions';

const ACCENT = '#0F766E';
const MM = ['Pink', 'Pale', 'White', 'Yellow (jaundiced)', 'Blue (cyanotic)', 'Brick red', 'Muddy / brown'];
const ATTITUDE = ['BAR (bright, alert)', 'QAR (quiet, alert)', 'Dull', 'Collapsed / unresponsive'];

export interface Triage {
  weightKg?: number; temperatureC?: number; heartRate?: number; respiratoryRate?: number; mucousMembranes?: string;
  crtSec?: number; painScore?: number; bodyConditionScore?: number; bcsScale?: 5 | 9; attitude?: string; notes?: string;
  byName?: string; at?: string;
}

const range = (txt?: string) => { const m = String(txt || '').match(/([\d.]+)\s*–\s*([\d.]+)/); return m ? [Number(m[1]), Number(m[2])] : null; };
const out = (v: string, txt?: string) => { const r = range(txt); const n = Number(v); return !!(r && v !== '' && Number.isFinite(n) && (n < r[0] || n > r[1])); };

/** Short one-line summary for cards and the visit form. */
export function triageLine(t: Triage | null | undefined, tr: (s: string, v?: any) => string): string {
  if (!t) return '';
  const parts = [
    t.weightKg != null ? `${t.weightKg} kg` : '', t.temperatureC != null ? `${t.temperatureC} °C` : '',
    t.heartRate != null ? `${tr('HR')} ${t.heartRate}` : '', t.respiratoryRate != null ? `${tr('RR')} ${t.respiratoryRate}` : '',
    t.mucousMembranes ? tr(t.mucousMembranes) : '', t.crtSec != null ? `${tr('CRT')} ${t.crtSec}s` : '',
    t.painScore != null ? `${tr('Pain')} ${t.painScore}/10` : '',
  ].filter(Boolean);
  return parts.join(' · ');
}

export default function TriageModal({ card, visible, onClose, onSaved }: {
  card: { _id: string; patient?: { name: string; species?: string } | null; triage?: Triage | null; priority?: string } | null;
  visible: boolean; onClose: () => void; onSaved: () => void;
}) {
  const tr = useTr();
  const species = card?.patient?.species ? SPECIES_ALIASES[card.patient.species] || card.patient.species : '';
  const ref = NORMAL_VITALS[species];
  const t0 = card?.triage || {};
  const s = (v: any) => (v == null ? '' : String(v));
  const [w, setW] = useState(''); const [temp, setTemp] = useState(''); const [hr, setHr] = useState(''); const [rr, setRr] = useState('');
  const [mm, setMm] = useState(''); const [crt, setCrt] = useState(''); const [pain, setPain] = useState(''); const [bcs, setBcs] = useState('');
  const [att, setAtt] = useState(''); const [notes, setNotes] = useState(''); const [urgent, setUrgent] = useState(false);
  const [saving, setSaving] = useState(false); const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setW(s(t0.weightKg)); setTemp(s(t0.temperatureC)); setHr(s(t0.heartRate)); setRr(s(t0.respiratoryRate));
    setMm(s(t0.mucousMembranes)); setCrt(s(t0.crtSec)); setPain(s(t0.painScore)); setBcs(s(t0.bodyConditionScore));
    setAtt(s(t0.attitude)); setNotes(s(t0.notes)); setUrgent(card?.priority === 'urgent'); setErr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, card?._id]);

  // Warning signs from the triage literature: abnormal gums, slow refill, strong pain, collapse.
  const warn = (mm && mm !== 'Pink') || Number(crt) > 2 || Number(pain) >= 5 || att.startsWith('Collapsed')
    || out(temp, ref?.temp) || out(hr, ref?.hr) || out(rr, ref?.rr);

  const save = async () => {
    if (!card) return;
    setSaving(true); setErr(null);
    try {
      const res = await businessFetch(`/api/v1/practice/flow/${card._id}/triage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weightKg: w, temperatureC: temp, heartRate: hr, respiratoryRate: rr, mucousMembranes: mm, crtSec: crt,
          painScore: pain, bodyConditionScore: bcs, bcsScale: 9, attitude: att, notes, urgent }),
      });
      if (res.ok) { onSaved(); onClose(); } else setErr(res.body?.message || tr('Please try again.'));
    } finally { setSaving(false); }
  };

  const num = (label: string, v: string, set: (x: string) => void, hint?: string, unit?: string) => (
    <View style={st.field}>
      <Text style={st.label}>{tr(label)}{unit ? ` (${unit})` : ''}</Text>
      <TextInput style={[st.input, out(v, hint) && st.inputWarn]} value={v} onChangeText={(x) => set(x.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" placeholderTextColor="#9CA3AF" placeholder={hint ? tr('Normal {r}', { r: hint }) : ''} />
      {out(v, hint) ? <Text style={st.warnText}>{tr('Outside the usual range ({r})', { r: hint || '' })}</Text> : null}
    </View>
  );
  const chips = (opts: string[], v: string, set: (x: string) => void) => (
    <View style={st.chips}>{opts.map((o) => (
      <Pressable key={o} onPress={() => set(v === o ? '' : o)} style={[st.chip, v === o && st.chipOn]}><Text style={[st.chipText, v === o && st.chipTextOn]}>{tr(o)}</Text></Pressable>
    ))}</View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.backdrop}>
        <View style={st.sheet}>
          <Text style={st.title}>{tr('Weight & vital signs')} · {card?.patient?.name || ''}</Text>
          <Text style={st.sub}>{tr('Fill what you measured; leave the rest. The doctor will see these when the consult starts.')}</Text>
          <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled">
            <View style={st.grid}>
              {num('Weight', w, setW, undefined, 'kg')}
              {num('Temperature', temp, setTemp, ref?.temp, '°C')}
              {num('Heart rate', hr, setHr, ref?.hr, '/min')}
              {num('Breathing rate', rr, setRr, ref?.rr, '/min')}
              {num('Capillary refill', crt, setCrt, '1–2 s', 's')}
              {num('Pain score', pain, setPain, '0–3', '0–10')}
              {num('Body condition', bcs, setBcs, '4–5', '1–9')}
            </View>
            <Text style={st.label}>{tr('Gums (mucous membranes)')}</Text>
            {chips(MM, mm, setMm)}
            <Text style={st.label}>{tr('Attitude')}</Text>
            {chips(ATTITUDE, att, setAtt)}
            <Text style={st.label}>{tr('Note for the doctor')}</Text>
            <TextInput style={[st.input, { minHeight: 60 }]} value={notes} onChangeText={setNotes} multiline maxLength={500} placeholder={tr('e.g. not eating since yesterday, vomited twice')} placeholderTextColor="#9CA3AF" />
            {warn ? <Text style={st.alert}>{tr('Some signs need attention. Consider marking this patient urgent and telling the doctor now.')}</Text> : null}
            <View style={st.urgentRow}>
              <Text style={st.urgentText}>{tr('Mark urgent (doctor sees first)')}</Text>
              <Switch value={urgent} onValueChange={setUrgent} />
            </View>
          </ScrollView>
          {err ? <Text style={st.err}>{err}</Text> : null}
          <View style={st.row}>
            <TouchableOpacity style={st.ghost} onPress={onClose}><Text style={st.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
            <TouchableOpacity style={st.primary} onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>{tr('Save vitals')}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: '#111827' },
  sub: { color: '#6B7280', fontSize: 12, marginTop: 4, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  field: { width: '47%', minWidth: 140 },
  label: { fontWeight: '700', color: '#374151', fontSize: 13, marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, color: '#111827', backgroundColor: '#fff' },
  inputWarn: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  warnText: { color: '#B45309', fontSize: 11, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipOn: { backgroundColor: ACCENT, borderColor: ACCENT },
  chipText: { color: '#374151', fontSize: 12 }, chipTextOn: { color: '#fff', fontWeight: '700' },
  alert: { backgroundColor: '#FEF3C7', color: '#92400E', padding: 8, borderRadius: 8, marginTop: 10, fontSize: 12 },
  urgentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  urgentText: { fontWeight: '700', color: '#B91C1C' },
  err: { color: '#B91C1C', marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12 },
  ghost: { paddingHorizontal: 16, paddingVertical: 10 }, ghostText: { color: '#374151', fontWeight: '700' },
  primary: { backgroundColor: ACCENT, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8, minWidth: 110, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
});
