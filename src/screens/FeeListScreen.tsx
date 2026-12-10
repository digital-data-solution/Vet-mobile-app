/** FeeListScreen — the clinic's own prices for consultations, procedures etc. */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const TEAL = '#0D9488';
interface Fee { _id: string; name: string; category?: string; price: number }

export default function FeeListScreen() {
  const tr = useTr();
  const [fees, setFees] = useState<Fee[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState(''); const [newPrice, setNewPrice] = useState(''); const [newCat, setNewCat] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await businessFetch('/api/v1/practice/fees', { method: 'GET' });
      const list: Fee[] = r.ok ? r.body?.data || [] : [];
      setFees(list);
      setPrices(Object.fromEntries(list.map((f) => [f._id, f.price ? String(f.price) : ''])));
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const savePrice = async (f: Fee) => {
    const v = parseFloat((prices[f._id] || '').replace(/,/g, ''));
    if (!Number.isFinite(v) || v < 0 || v === f.price) return;
    const r = await businessFetch(`/api/v1/practice/fees/${f._id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ price: v }) });
    if (r.ok) setFees((xs) => xs.map((x) => (x._id === f._id ? { ...x, price: v } : x)));
    else showAlert(tr("Error"), r.body?.message || 'Could not save the price.');
  };
  const remove = (f: Fee) => showAlert(tr("Remove?"), `Remove "${f.name}" from your fee list?`, [
    { text: tr("Cancel"), style: 'cancel' },
    { text: tr("Remove"), style: 'destructive', onPress: async () => {
      const r = await businessFetch(`/api/v1/practice/fees/${f._id}`, { method: 'DELETE' });
      if (r.ok) load(); else showAlert(tr("Error"), r.body?.message || 'Could not remove.');
    } },
  ]);
  const add = async () => {
    const price = parseFloat(newPrice.replace(/,/g, ''));
    if (!newName.trim() || !Number.isFinite(price)) { showAlert(tr("Add a fee"), tr("Enter the service name and its price.")); return; }
    const r = await businessFetch('/api/v1/practice/fees', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), price, category: newCat.trim() || 'Other' }) });
    if (r.ok) { setNewName(''); setNewPrice(''); setNewCat(''); load(); } else showAlert(tr("Error"), r.body?.message || 'Could not add.');
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  const groups = Array.from(new Set(fees.map((f) => f.category || 'Other')));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#F9FAFB' }} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={styles.hint}>{tr("Set your prices once; they fill in automatically when you bill a visit. Prices save when you leave the box.")}</Text>
      {groups.map((g) => (
        <View key={g}>
          <Text style={styles.group}>{g}</Text>
          {fees.filter((f) => (f.category || 'Other') === g).map((f) => (
            <View key={f._id} style={styles.row}>
              <Text style={styles.name}>{f.name}</Text>
              <TextInput style={[styles.input, !f.price && styles.unpriced]} value={prices[f._id] ?? ''} placeholder={tr("Price")} keyboardType="decimal-pad"
                onChangeText={(t) => setPrices((p) => ({ ...p, [f._id]: t }))} onBlur={() => savePrice(f)} onSubmitEditing={() => savePrice(f)} />
              <TouchableOpacity onPress={() => remove(f)}><Text style={styles.remove}>✕</Text></TouchableOpacity>
            </View>
          ))}
        </View>
      ))}
      <Text style={styles.group}>{tr("Add a service")}</Text>
      <TextInput style={[styles.input, styles.full]} value={newName} onChangeText={setNewName} placeholder={tr("Service (e.g. Dental scaling)")} />
      <View style={styles.row}>
        <TextInput style={[styles.input, { flex: 1 }]} value={newCat} onChangeText={setNewCat} placeholder={tr("Group (optional)")} />
        <TextInput style={[styles.input, { flex: 1 }]} value={newPrice} onChangeText={setNewPrice} placeholder={tr("Price")} keyboardType="decimal-pad" />
      </View>
      <TouchableOpacity style={styles.addBtn} onPress={add}><Text style={styles.addText}>{tr("+ Add to fee list")}</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  hint: { fontSize: 13, color: '#6B7280', marginBottom: 10 },
  group: { fontSize: 14, fontWeight: '900', color: TEAL, marginTop: 14, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 14, color: '#111827' },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 10, fontSize: 15, marginBottom: 8, backgroundColor: '#fff', width: 110 },
  full: { width: '100%' },
  unpriced: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  remove: { color: '#B91C1C', fontWeight: '800', fontSize: 15, paddingHorizontal: 4, marginBottom: 8 },
  addBtn: { backgroundColor: TEAL, borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  addText: { color: '#fff', fontWeight: '800' },
});
