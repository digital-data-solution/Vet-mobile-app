// ─────────────────────────────────────────────────────────────────────────────
// Lab queue — tests the doctors have ordered, urgent first then oldest. The lab
// enters each result here; the ordering doctor gets "results ready" at once.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import { businessFetch, uploadFile } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const ACCENT = '#0F766E';
const RESULT_STATUSES: { key: string; label: string; color: string }[] = [
  { key: 'normal', label: 'Normal', color: '#15803D' },
  { key: 'abnormal', label: 'Abnormal', color: '#B91C1C' },
  { key: 'inconclusive', label: 'Inconclusive', color: '#B45309' },
];
interface Req {
  _id: string; testName: string; sampleType?: string; notes?: string; urgent?: boolean;
  requestedAt: string; requestedByName?: string;
  patient?: { _id: string; name: string; species?: string; breed?: string }; client?: { name?: string };
}
const ago = (d: string) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000));

export default function LabQueueScreen({ navigation }: any) {
  const tr = useTr();
  const [items, setItems] = useState<Req[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<Req | null>(null);
  const [results, setResults] = useState(''); const [ref, setRef] = useState('');
  const [status, setStatus] = useState('normal'); const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileUrl, setFileUrl] = useState(''); const [uploading, setUploading] = useState(false);

  // X-ray / ultrasound images, machine printouts or PDF reports (up to 10 MB).
  const attach = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 10 * 1024 * 1024) { showAlert(tr('File too large'), tr('Photos and documents can be up to 10 MB.')); return; }
    const ext = (a.name?.includes('.') ? a.name.split('.').pop() : a.mimeType === 'application/pdf' ? 'pdf' : 'jpg')!.toLowerCase();
    setUploading(true);
    try {
      const up = await uploadFile('/api/upload/clinical-file', a.uri, `lab-result.${ext}`, undefined, 'file');
      if (up.ok && up.body?.url) setFileUrl(up.body.url);
      else showAlert(tr('Upload failed'), up.userMessage || tr('Could not upload the file.'));
    } finally { setUploading(false); }
  };
  const timer = useRef<any>(null);

  const load = useCallback(async () => {
    const res = await businessFetch('/api/v1/practice/lab-queue', { method: 'GET' });
    if (res.ok) setItems(res.body?.data || []);
    else if (res.status === 403) showAlert(tr('Lab queue'), res.body?.message || '');
    setLoading(false); setRefreshing(false);
  }, [tr]);

  useFocusEffect(useCallback(() => {
    load(); timer.current = setInterval(load, 30000);
    return () => clearInterval(timer.current);
  }, [load]));

  const openReq = (r: Req) => { setOpen(r); setResults(''); setRef(''); setStatus('normal'); setNotes(r.notes || ''); setFileUrl(''); };

  const save = async () => {
    if (!open) return;
    if (!results.trim() && !fileUrl) { showAlert(tr('Results needed'), tr('Type the findings or attach the image or report first.')); return; }
    setBusy(true);
    try {
      const res = await businessFetch(`/api/v1/practice/lab/${open._id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ results: results.trim() || tr('See attached file'), attachmentUrl: fileUrl || undefined, referenceRange: ref.trim() || undefined, status, notes: notes.trim() || undefined, performedAt: new Date().toISOString() }),
      });
      if (res.ok) { setOpen(null); load(); showAlert(tr('Result saved'), tr('The doctor has been alerted.')); }
      else showAlert(tr('Could not save'), res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };

  if (loading) return <View style={s.center}><ActivityIndicator color={ACCENT} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: '#FAFAFA' }}>
      <FlatList
        data={items}
        keyExtractor={(x) => x._id}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListHeaderComponent={<Text style={s.head}>{tr('{n} test(s) waiting', { n: items.length })}</Text>}
        ListEmptyComponent={<Text style={s.empty}>{tr('No tests waiting. New requests from the doctors appear here.')}</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={[s.card, item.urgent && s.cardUrgent]} onPress={() => openReq(item)} activeOpacity={0.8}>
            <View style={s.row}>
              <Text style={s.test}>{item.testName}</Text>
              {item.urgent ? <Text style={s.urgent}>{tr('Urgent')}</Text> : null}
            </View>
            <Text style={s.meta}>{[item.patient?.name, item.patient?.species ? tr(item.patient.species) : null, item.client?.name].filter(Boolean).join(' · ')}</Text>
            <Text style={s.meta}>{[item.sampleType, item.requestedByName ? tr('Requested by {name}', { name: item.requestedByName }) : null, tr('{n} min ago', { n: ago(item.requestedAt) })].filter(Boolean).join(' · ')}</Text>
            {item.notes ? <Text style={s.note}>{item.notes}</Text> : null}
            <Text style={s.cta}>{tr('Enter result')}</Text>
          </TouchableOpacity>
        )}
      />

      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(null)}>
          <Pressable style={s.sheet}>
            <ScrollView>
              <Text style={s.sheetTitle}>{open?.testName}</Text>
              <Text style={s.meta}>{[open?.patient?.name, open?.sampleType].filter(Boolean).join(' · ')}</Text>
              <TextInput style={[s.input, { minHeight: 90 }]} multiline placeholder={tr('Results / values / findings')} placeholderTextColor="#A1A1AA" value={results} onChangeText={setResults} />
              <TextInput style={s.input} placeholder={tr('Reference range (optional)')} placeholderTextColor="#A1A1AA" value={ref} onChangeText={setRef} />
              <View style={s.statusRow}>
                {RESULT_STATUSES.map((x) => (
                  <TouchableOpacity key={x.key} onPress={() => setStatus(x.key)} style={[s.chip, status === x.key && { borderColor: x.color, backgroundColor: '#fff' }]}>
                    <Text style={[s.chipText, status === x.key && { color: x.color, fontWeight: '700' }]}>{tr(x.label)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput style={s.input} placeholder={tr('Notes (optional)')} placeholderTextColor="#A1A1AA" value={notes} onChangeText={setNotes} />
              <TouchableOpacity style={s.attach} onPress={attach} disabled={uploading}>
                {uploading ? <ActivityIndicator color={ACCENT} /> : <Text style={s.attachText}>{fileUrl ? tr('File attached. Tap to change') : tr('Attach image or PDF (X-ray, scan, machine printout)')}</Text>}
              </TouchableOpacity>
              {open?.patient ? (
                <TouchableOpacity onPress={() => { const id = open.patient!._id; setOpen(null); navigation.navigate('PatientDetail', { patientId: id }); }}>
                  <Text style={s.link}>{tr('Open the patient record')}</Text>
                </TouchableOpacity>
              ) : null}
              <View style={s.btnRow}>
                <TouchableOpacity style={s.ghost} onPress={() => setOpen(null)}><Text style={s.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
                <TouchableOpacity style={s.primary} onPress={save} disabled={busy}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tr('Save result')}</Text>}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  attach: { borderWidth: 1, borderStyle: 'dashed', borderColor: ACCENT, borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 10 },
  attachText: { color: ACCENT, fontWeight: '600', fontSize: 13 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  head: { fontSize: 13, color: '#52525B', marginBottom: 10, fontWeight: '600' },
  empty: { color: '#71717A', fontSize: 13, textAlign: 'center', marginTop: 24 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 12, padding: 12, marginBottom: 8 },
  cardUrgent: { borderLeftWidth: 4, borderLeftColor: '#DC2626' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  test: { fontSize: 15, fontWeight: '700', color: '#18181B', flex: 1 },
  urgent: { fontSize: 11, color: '#fff', backgroundColor: '#DC2626', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  meta: { fontSize: 12, color: '#52525B', marginTop: 3 },
  note: { fontSize: 12, color: '#71717A', marginTop: 4, fontStyle: 'italic' },
  cta: { fontSize: 13, color: ACCENT, fontWeight: '600', marginTop: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '90%' },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: '#18181B' },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 10, fontSize: 14, color: '#18181B' },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  chip: { flex: 1, borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, paddingVertical: 9, alignItems: 'center', backgroundColor: '#FAFAFA' },
  chipText: { fontSize: 13, color: '#52525B' },
  link: { color: ACCENT, fontSize: 13, marginTop: 12 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, padding: 12, alignItems: 'center' },
  ghostText: { color: '#18181B', fontWeight: '600' },
  primary: { flex: 1, backgroundColor: ACCENT, borderRadius: 8, padding: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
});
