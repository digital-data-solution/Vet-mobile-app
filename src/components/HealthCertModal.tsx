// Health / travel certificate form: the vet confirms the exam and the journey
// details, the server numbers the certificate, then it opens for printing.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const ACCENT = '#0F766E';
const PURPOSES = ['Travel', 'Sale', 'Show', 'Transport', 'Boarding'];
export const DEFAULT_FINDINGS = 'clinically healthy, free from clinical signs of infectious or contagious disease and external parasites, and fit for the intended journey';

export default function HealthCertModal({ patientId, visible, onClose, onIssued }: {
  patientId: string; visible: boolean; onClose: () => void; onIssued: (cert: any) => void;
}) {
  const tr = useTr();
  const [purpose, setPurpose] = useState('Travel');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [transport, setTransport] = useState('');
  const [validDays, setValidDays] = useState('10');
  const [findings, setFindings] = useState(DEFAULT_FINDINGS);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPurpose('Travel'); setDestination(''); setTravelDate(''); setTransport(''); setValidDays('10'); setFindings(DEFAULT_FINDINGS); setNotes('');
  }, [visible]);

  const issue = async () => {
    if (travelDate && Number.isNaN(Date.parse(travelDate))) { showAlert(tr('Check the date'), tr('Write the travel date as YYYY-MM-DD.')); return; }
    setBusy(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}/certificates`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'health', purpose, destination, travelDate: travelDate || undefined, transport, validDays: Number(validDays) || undefined, findings: findings.trim() || undefined, notes }),
      });
      if (res.ok && res.body?.data) { onIssued(res.body.data); onClose(); }
      else showAlert(tr('Could not issue'), res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={s.title}>{tr('Health certificate')}</Text>
            <Text style={s.hint}>{tr('Examine the animal first. The certificate prints with its vaccines and parasite treatments from the record.')}</Text>
            <Text style={s.label}>{tr('Purpose')}</Text>
            <View style={s.chips}>
              {PURPOSES.map((p) => (
                <TouchableOpacity key={p} style={[s.chip, purpose === p && s.chipOn]} onPress={() => setPurpose(p)}>
                  <Text style={[s.chipText, purpose === p && s.chipTextOn]}>{tr(p)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={s.input} placeholder={tr('Destination (town / country)')} placeholderTextColor="#A1A1AA" value={destination} onChangeText={setDestination} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[s.input, { flex: 1 }]} placeholder={tr('Travel date YYYY-MM-DD')} placeholderTextColor="#A1A1AA" value={travelDate} onChangeText={setTravelDate} />
              <TextInput style={[s.input, { width: 110 }]} placeholder={tr('Valid days')} placeholderTextColor="#A1A1AA" value={validDays} onChangeText={setValidDays} keyboardType="number-pad" />
            </View>
            {travelDate && !Number.isNaN(Date.parse(travelDate)) && Number(validDays) > 0 && Date.parse(travelDate) > Date.now() + Number(validDays) * 86400000
              ? <Text style={s.warn}>{tr('The certificate expires before the travel date. Increase the valid days or examine closer to travel.')}</Text> : null}
            <TextInput style={s.input} placeholder={tr('Means of transport (e.g. air, road)')} placeholderTextColor="#A1A1AA" value={transport} onChangeText={setTransport} />
            <Text style={s.label}>{tr('I examined the animal and found it…')}</Text>
            <TextInput style={[s.input, { minHeight: 80 }]} multiline value={findings} onChangeText={setFindings} />
            <TextInput style={s.input} placeholder={tr('Remarks (optional)')} placeholderTextColor="#A1A1AA" value={notes} onChangeText={setNotes} />
            <View style={s.btnRow}>
              <TouchableOpacity style={s.ghost} onPress={onClose}><Text style={s.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
              <TouchableOpacity style={s.primary} onPress={issue} disabled={busy}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tr('Issue and print')}</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '92%' },
  title: { fontSize: 16, fontWeight: '700', color: '#18181B' },
  hint: { fontSize: 12, color: '#71717A', marginTop: 4 },
  warn: { fontSize: 12, color: '#B45309', marginTop: 6 },
  label: { fontSize: 12, fontWeight: '600', color: '#52525B', marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: ACCENT, borderColor: ACCENT },
  chipText: { fontSize: 12, color: '#3F3F46' },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 8, fontSize: 14, color: '#18181B' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, padding: 12, alignItems: 'center' },
  ghostText: { color: '#18181B', fontWeight: '600' },
  primary: { flex: 1, backgroundColor: ACCENT, borderRadius: 8, padding: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
});
