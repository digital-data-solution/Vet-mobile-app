// Doctor orders lab tests for one patient: tick common tests and/or type others.
// Each test lands in the lab queue; the result alerts the doctor when entered.
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';
import { LAB_TESTS } from '../constants/clinicalOptions';

const ACCENT = '#0F766E';

export default function LabRequestModal({ patient, visible, onClose, onSent }: {
  patient: { _id: string; name: string } | null; visible: boolean; onClose: () => void; onSent?: () => void;
}) {
  const tr = useTr();
  const [picked, setPicked] = useState<string[]>([]);
  const [other, setOther] = useState('');
  const [notes, setNotes] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = (t: string) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  const reset = () => { setPicked([]); setOther(''); setNotes(''); setUrgent(false); };

  const send = async () => {
    const tests = [...picked, ...other.split(',').map((x) => x.trim()).filter(Boolean)];
    if (!patient || !tests.length) { showAlert(tr('Lab request'), tr('Pick at least one test.')); return; }
    setBusy(true);
    try {
      // Each test carries its own sample type (EDTA for a CBC, serum for biochem…).
      const samples = Object.fromEntries(LAB_TESTS.filter(([t]) => picked.includes(t)));
      const res = await businessFetch(`/api/v1/practice/patients/${patient._id}/lab-requests`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tests, notes, urgent, samples }),
      });
      if (res.ok) {
        showAlert(tr('Sent to the lab'), tr('{n} test(s) for {name} are now in the lab queue.', { n: tests.length, name: patient.name }));
        reset(); onClose(); onSent?.();
      } else showAlert(tr('Could not send'), res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Text style={s.title}>{tr('Request lab tests')}{patient ? ` · ${patient.name}` : ''}</Text>
          <ScrollView style={{ maxHeight: 380 }}>
            {LAB_TESTS.map(([t, sample]) => {
              const on = picked.includes(t);
              return (
                <TouchableOpacity key={t} style={s.row} onPress={() => toggle(t)} activeOpacity={0.7}>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? ACCENT : '#A1A1AA'} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={s.test}>{t}</Text>
                    <Text style={s.sample}>{sample}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TextInput style={s.input} placeholder={tr('Other tests (separate with commas)')} placeholderTextColor="#A1A1AA" value={other} onChangeText={setOther} />
          <TextInput style={s.input} placeholder={tr('Note for the lab (optional)')} placeholderTextColor="#A1A1AA" value={notes} onChangeText={setNotes} />
          <View style={s.urgentRow}>
            <Text style={s.test}>{tr('Urgent')}</Text>
            <Switch value={urgent} onValueChange={setUrgent} trackColor={{ true: '#DC2626' }} />
          </View>
          <View style={s.btnRow}>
            <TouchableOpacity style={s.ghost} onPress={onClose}><Text style={s.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
            <TouchableOpacity style={s.primary} onPress={send} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tr('Send to lab')}{picked.length ? ` (${picked.length})` : ''}</Text>}
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '92%' },
  title: { fontSize: 16, fontWeight: '700', color: '#18181B', marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F4F4F5' },
  test: { fontSize: 14, color: '#18181B', fontWeight: '500' },
  sample: { fontSize: 12, color: '#71717A', marginTop: 1 },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 10, fontSize: 14, color: '#18181B' },
  urgentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, padding: 12, alignItems: 'center' },
  ghostText: { color: '#18181B', fontWeight: '600' },
  primary: { flex: 1, backgroundColor: ACCENT, borderRadius: 8, padding: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
});
