/**
 * ClinicUseScreen.tsx — record consumables and drugs taken from the store for
 * treatment or ward use (IV fluids, cotton wool, syringes, injectables…).
 * Stock comes down at once; each entry records who took it, when, and for
 * which patient, so the owner can see where the store goes.
 */
import { useTr } from '../i18n/tr';
import React, { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { money } from '../utils/money';
import { activeStaffId, getActiveRep } from '../utils/businessSession';

interface Product { _id: string; name: string; quantity: number; unit?: string; costPrice?: number; isControlled?: boolean }
interface Patient { _id: string; name: string; species?: string; client?: { name?: string } }
interface Entry { usage: string; at: string; by: string; note?: string; patient?: { name: string; species?: string } | null; items: { name: string; quantity: number }[]; cost: number }
const ACCENT = '#0F766E';

export default function ClinicUseScreen({ route }: any) {
  const tr = useTr();
  const presetPatient: Patient | null = route?.params?.patient || null;
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [recent, setRecent] = useState<Entry[]>([]);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Record<string, { p: Product; qty: string }>>({});
  const [patient, setPatient] = useState<Patient | null>(presetPatient);
  const [pickOpen, setPickOpen] = useState(false);
  const [pq, setPq] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [pr, pa, rc] = await Promise.all([
        businessFetch('/api/v1/business/products', { method: 'GET' }),
        businessFetch('/api/v1/practice/patients', { method: 'GET' }),
        businessFetch('/api/v1/business/clinic-use', { method: 'GET' }),
      ]);
      if (pr.ok) setProducts(pr.body?.data || []);
      if (pa.ok) setPatients(pa.body?.data || []);
      if (rc.ok) setRecent((rc.body?.data || []).slice(0, 15));
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? products.filter((p) => p.name.toLowerCase().includes(s)) : products).slice(0, 60);
  }, [q, products]);
  const pFiltered = useMemo(() => {
    const s = pq.trim().toLowerCase();
    return (s ? patients.filter((p) => `${p.name} ${p.species || ''} ${p.client?.name || ''}`.toLowerCase().includes(s)) : patients).slice(0, 50);
  }, [pq, patients]);

  const lines = Object.values(cart);
  const cost = lines.reduce((s, l) => s + (l.p.costPrice || 0) * (Number(l.qty) || 0), 0);
  const add = (p: Product) => setCart((c) => ({ ...c, [p._id]: { p, qty: c[p._id] ? String((Number(c[p._id].qty) || 0) + 1) : '1' } }));
  const setQty = (id: string, v: string) => setCart((c) => {
    if (v === '0') { const { [id]: _, ...rest } = c; return rest; }
    return { ...c, [id]: { ...c[id], qty: v.replace(/[^\d.]/g, '') } };
  });

  const save = async () => {
    const items = lines.map((l) => ({ productId: l.p._id, quantity: Number(l.qty) || 0 })).filter((i) => i.quantity > 0);
    if (!items.length) return showAlert(tr("Nothing to record"), tr("Tap the items that were used."));
    setSaving(true);
    try {
      const res = await businessFetch('/api/v1/business/clinic-use', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, patientId: patient?._id, note: note.trim() || undefined, staffId: activeStaffId() }),
      });
      if (res.ok) {
        showAlert(tr("Recorded ✅"), `${items.length} item${items.length === 1 ? '' : 's'} taken from the store${patient ? ` for ${patient.name}` : ''}. Value ${money(res.body?.data?.cost || 0)}.`);
        setCart({}); setNote(''); if (!presetPatient) setPatient(null); load();
      } else showAlert(tr("Not recorded"), res.body?.message || 'Could not record.');
    } finally { setSaving(false); }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={ACCENT} /></View>;
  const rep = getActiveRep();

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>{tr("Record what was taken from the store or pharmacy for treatment or ward use (IV fluids, cotton wool, syringes, drugs…). Stock comes down at once and the owner sees who took what, when and for which patient.")}</Text>
      <Text style={styles.by}>{tr('Recorded by')} {rep ? rep.name : tr('Owner')}</Text>

      <Text style={styles.label}>{tr("For which patient?")}</Text>
      <TouchableOpacity style={styles.patientBtn} onPress={() => setPickOpen(true)}>
        <Text style={styles.patientText}>{patient ? `🐾 ${patient.name}${patient.species ? ` (${patient.species})` : ''}${patient.client?.name ? ` · ${patient.client.name}` : ''}` : tr('🏥 General clinic / ward use — tap to pick a patient')}</Text>
      </TouchableOpacity>

      <Text style={styles.label}>{tr("Items used")}</Text>
      <TextInput style={styles.input} value={q} onChangeText={setQ} placeholder={tr("Search the store…")} placeholderTextColor="#9CA3AF" />
      <View style={styles.list}>
        {filtered.map((p) => (
          <Pressable key={p._id} style={[styles.pRow, p.quantity <= 0 && { opacity: 0.45 }]} onPress={() => p.quantity > 0 && add(p)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pName}>{p.isControlled ? '🔒 ' : ''}{p.name}</Text>
              <Text style={styles.pMeta}>{p.quantity} {p.unit || ''} {tr('in store')}</Text>
            </View>
            {cart[p._id] ? <Text style={styles.inCart}>✓</Text> : <Text style={styles.plus}>＋</Text>}
          </Pressable>
        ))}
        {!filtered.length ? <Text style={styles.empty}>{tr("No items. Add your consumables and drugs in Inventory first.")}</Text> : null}
      </View>

      {lines.length ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{tr("Taking from the store")}</Text>
          {lines.map((l) => (
            <View key={l.p._id} style={styles.line}>
              <Text style={{ flex: 1, fontWeight: '700', color: '#111827' }}>{l.p.name}</Text>
              <TextInput style={styles.qty} value={l.qty} onChangeText={(v) => setQty(l.p._id, v)} keyboardType="decimal-pad" />
              <Text style={styles.unit}>{l.p.unit || ''}</Text>
              <TouchableOpacity onPress={() => setQty(l.p._id, '0')}><Text style={styles.remove}>✕</Text></TouchableOpacity>
            </View>
          ))}
          <TextInput style={[styles.input, { marginTop: 10 }]} value={note} onChangeText={setNote} placeholder={tr("Note (optional) e.g. drip for dehydration")} placeholderTextColor="#9CA3AF" />
          <Text style={styles.cost}>{tr('Store value')}: {money(cost)}</Text>
          <TouchableOpacity style={styles.save} onPress={save} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{tr("Record use")}</Text>}
          </TouchableOpacity>
          <Text style={styles.hint}>{tr("To charge the client for items, add them to the patient's bill (Patient → + New bill) instead. Billing also takes them out of stock, so don't record them twice.")}</Text>
        </View>
      ) : null}

      <Text style={[styles.label, { marginTop: 22 }]}>{tr("Recent clinic use")}</Text>
      {recent.length ? recent.map((e) => (
        <View key={e.usage} style={styles.entry}>
          <Text style={styles.entryHead}>{new Date(e.at).toLocaleString()} · {e.by}{e.patient ? ` · 🐾 ${e.patient.name}` : ` · ${tr('general use')}`}</Text>
          <Text style={styles.entryItems}>{e.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}</Text>
          <Text style={styles.entryCost}>{money(e.cost)}{e.note ? ` · ${e.note}` : ''}</Text>
        </View>
      )) : <Text style={styles.empty}>{tr("Nothing recorded yet.")}</Text>}

      <Modal visible={pickOpen} transparent animationType="slide" onRequestClose={() => setPickOpen(false)}>
        <View style={styles.modalWrap}><View style={styles.modalCard}>
          <Text style={styles.cardTitle}>{tr("Pick the patient")}</Text>
          <TextInput style={styles.input} value={pq} onChangeText={setPq} placeholder={tr("Search patient or owner…")} placeholderTextColor="#9CA3AF" />
          <TouchableOpacity style={styles.pRow} onPress={() => { setPatient(null); setPickOpen(false); }}><Text style={styles.pName}>{tr("🏥 General clinic / ward use (no patient)")}</Text></TouchableOpacity>
          <FlatList data={pFiltered} keyExtractor={(p) => p._id} style={{ maxHeight: 340 }}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.pRow} onPress={() => { setPatient(item); setPickOpen(false); }}>
                <Text style={styles.pName}>🐾 {item.name}{item.species ? ` (${item.species})` : ''}</Text>
                {item.client?.name ? <Text style={styles.pMeta}>  {item.client.name}</Text> : null}
              </TouchableOpacity>
            )} />
          <TouchableOpacity onPress={() => setPickOpen(false)}><Text style={[styles.hint, { textAlign: 'center', marginTop: 10 }]}>{tr("Close")}</Text></TouchableOpacity>
        </View></View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  intro: { color: '#374151', fontSize: 13, lineHeight: 19 },
  by: { color: '#6B7280', fontSize: 12, marginTop: 6 },
  label: { fontWeight: '800', color: '#111827', marginTop: 16, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 12, color: '#111827' },
  patientBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: ACCENT, borderRadius: 10, padding: 12 },
  patientText: { color: ACCENT, fontWeight: '700' },
  list: { marginTop: 8, backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB' },
  pRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  pName: { fontWeight: '700', color: '#111827' },
  pMeta: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  plus: { color: ACCENT, fontSize: 22, fontWeight: '800' },
  inCart: { color: '#fff', backgroundColor: ACCENT, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, fontWeight: '900' },
  empty: { color: '#6B7280', padding: 12 },
  card: { marginTop: 16, backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#99F6E4' },
  cardTitle: { fontWeight: '900', color: '#111827', fontSize: 16, marginBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8 },
  qty: { width: 64, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, padding: 6, textAlign: 'center', color: '#111827' },
  unit: { width: 50, color: '#6B7280', fontSize: 12 },
  remove: { color: '#DC2626', fontWeight: '900', paddingHorizontal: 6 },
  cost: { marginTop: 10, color: '#374151', fontWeight: '700' },
  save: { backgroundColor: ACCENT, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 },
  saveText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  hint: { color: '#6B7280', fontSize: 12, marginTop: 8 },
  entry: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  entryHead: { color: '#6B7280', fontSize: 12 },
  entryItems: { color: '#111827', fontWeight: '700', marginTop: 4 },
  entryCost: { color: '#0F766E', fontSize: 12, marginTop: 2 },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18 },
});
