// Treatment estimate: services from the fee list, items from stock, or any
// line typed in. The owner approves (signs) it on the patient record; later
// "Bill this estimate" turns it into a real bill.
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Dropdown from '../components/Dropdown';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { money } from '../utils/money';
import { useTr } from '../i18n/tr';

const ACCENT = '#0F766E';
interface Line { name: string; unitPrice: string; quantity: string; productId?: string | null }
const num = (s: string) => { const n = parseFloat(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

export default function EstimateScreen({ route, navigation }: any) {
  const tr = useTr();
  const patient = route.params.patient;
  const existing = route.params.estimate;
  const [loading, setLoading] = useState(true);
  const [fees, setFees] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [title, setTitle] = useState(existing?.title || '');
  const [lines, setLines] = useState<Line[]>(existing?.lines?.map((l: any) => ({ name: l.name, unitPrice: String(l.unitPrice), quantity: String(l.quantity), productId: l.productId || null })) || []);
  const [discount, setDiscount] = useState(existing?.discount ? String(existing.discount) : '');
  const [variance, setVariance] = useState<number>(existing?.variancePct ?? 10);
  const [validDays, setValidDays] = useState(String(existing?.validDays || 14));
  const [notes, setNotes] = useState(existing?.notes || '');
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    Promise.all([
      businessFetch('/api/v1/practice/fees', { method: 'GET' }),
      businessFetch('/api/v1/business/products', { method: 'GET' }).catch(() => null),
    ]).then(([f, p]) => {
      setFees(f.ok ? f.body?.data || [] : []);
      setProducts(p?.ok ? (p.body?.data || []).filter((x: any) => x.isActive !== false) : []);
    }).finally(() => setLoading(false));
  }, []));

  const feeLabel = (f: any) => `${f.name} — ${money(f.price)}`;
  const prodLabel = (p: any) => `${p.name} — ${money(p.sellPrice)}`;
  const sub = lines.reduce((s, l) => s + num(l.unitPrice) * num(l.quantity), 0);
  const total = Math.max(0, sub - num(discount));
  const setLine = (i: number, patch: Partial<Line>) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const feeOptions = useMemo(() => fees.map(feeLabel), [fees]);
  const prodOptions = useMemo(() => products.map(prodLabel), [products]);

  const save = async () => {
    const clean = lines.filter((l) => l.name.trim());
    if (!clean.length) { showAlert(tr('Nothing to estimate'), tr('Add at least one item.')); return; }
    if (clean.some((l) => num(l.unitPrice) <= 0)) { showAlert(tr('Missing price'), tr('Every item needs a price.')); return; }
    setSaving(true);
    try {
      const body = JSON.stringify({
        title, discount: num(discount), variancePct: variance, validDays: num(validDays) || 14, notes,
        lines: clean.map((l) => ({ name: l.name.trim(), unitPrice: num(l.unitPrice), quantity: num(l.quantity) || 1, productId: l.productId || undefined })),
      });
      const res = existing
        ? await businessFetch(`/api/v1/practice/estimates/${existing._id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })
        : await businessFetch(`/api/v1/practice/patients/${patient._id}/estimates`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (res.ok) navigation.goBack();
      else showAlert(tr('Could not save'), res.body?.message || tr('Please try again.'));
    } finally { setSaving(false); }
  };

  if (loading) return <View style={s.center}><ActivityIndicator color={ACCENT} /></View>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#FAFAFA' }} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{tr('Estimate for {name}', { name: patient.name })}</Text>
      <TextInput style={s.input} placeholder={tr('What it is for (e.g. Spay, fracture repair)')} placeholderTextColor="#A1A1AA" value={title} onChangeText={setTitle} />

      <Text style={s.section}>{tr('Items')}</Text>
      {lines.map((l, i) => (
        <View key={i} style={s.lineCard}>
          <TextInput style={s.input} value={l.name} onChangeText={(t) => setLine(i, { name: t })} placeholder={tr('Item')} placeholderTextColor="#A1A1AA" />
          <View style={s.row}>
            <TextInput style={[s.input, { flex: 2 }]} value={l.unitPrice} onChangeText={(t) => setLine(i, { unitPrice: t })} keyboardType="decimal-pad" placeholder={tr('Price')} placeholderTextColor="#A1A1AA" />
            <TextInput style={[s.input, { flex: 1 }]} value={l.quantity} onChangeText={(t) => setLine(i, { quantity: t })} keyboardType="decimal-pad" placeholder={tr('Qty')} placeholderTextColor="#A1A1AA" />
            <Text style={s.lineTotal}>{money(num(l.unitPrice) * num(l.quantity))}</Text>
          </View>
          <Text style={s.remove} onPress={() => setLines((xs) => xs.filter((_, j) => j !== i))}>{tr('Remove')}</Text>
        </View>
      ))}
      {feeOptions.length ? <Dropdown label={tr('Add a service from the fee list')} value="" options={feeOptions} onChange={(v) => {
        const f = fees.find((x) => feeLabel(x) === v); if (f) setLines((xs) => [...xs, { name: f.name, unitPrice: f.price ? String(f.price) : '', quantity: '1' }]);
      }} /> : null}
      {prodOptions.length ? <Dropdown label={tr('Add a drug or item from stock')} value="" options={prodOptions} onChange={(v) => {
        const p = products.find((x) => prodLabel(x) === v); if (p) setLines((xs) => [...xs, { name: p.name, unitPrice: String(p.sellPrice || ''), quantity: '1', productId: p._id }]);
      }} /> : null}
      <TouchableOpacity onPress={() => setLines((xs) => [...xs, { name: '', unitPrice: '', quantity: '1' }])}><Text style={s.link}>{tr('+ Add another item')}</Text></TouchableOpacity>

      <View style={s.row}>
        <View style={{ flex: 1 }}><Text style={s.label}>{tr('Discount')}</Text><TextInput style={s.input} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#A1A1AA" /></View>
        <View style={{ flex: 1 }}><Text style={s.label}>{tr('Valid for (days)')}</Text><TextInput style={s.input} value={validDays} onChangeText={setValidDays} keyboardType="number-pad" /></View>
      </View>
      <Text style={s.label}>{tr('Final bill may be up to … more')}</Text>
      <View style={s.chips}>
        {[0, 10, 20, 30].map((v) => (
          <TouchableOpacity key={v} style={[s.chip, variance === v && s.chipOn]} onPress={() => setVariance(v)}>
            <Text style={[s.chipText, variance === v && s.chipTextOn]}>{v ? `${v}%` : tr('Fixed')}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput style={[s.input, { minHeight: 70 }]} multiline value={notes} onChangeText={setNotes} placeholder={tr('Notes for the owner (optional)')} placeholderTextColor="#A1A1AA" />

      <View style={s.totalBox}>
        <Text style={s.totalLabel}>{tr('Estimated total')}</Text>
        <Text style={s.total}>{money(total)}</Text>
        {variance ? <Text style={s.hint}>{tr('Up to {amount}', { amount: money(total * (1 + variance / 100)) })}</Text> : null}
      </View>
      <TouchableOpacity style={s.primary} onPress={save} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tr('Save estimate')}</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: '#18181B', marginBottom: 6 },
  section: { fontSize: 14, fontWeight: '700', color: ACCENT, marginTop: 16, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '600', color: '#52525B', marginTop: 10 },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 6, fontSize: 14, color: '#18181B', backgroundColor: '#fff' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  lineCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 10, padding: 10, marginTop: 8 },
  lineTotal: { width: 110, textAlign: 'right', fontWeight: '600', color: '#18181B', marginTop: 6 },
  remove: { color: '#B91C1C', fontSize: 12, marginTop: 6, alignSelf: 'flex-end' },
  link: { color: ACCENT, fontWeight: '600', marginTop: 10 },
  chips: { flexDirection: 'row', gap: 6, marginTop: 6 },
  chip: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fff' },
  chipOn: { backgroundColor: ACCENT, borderColor: ACCENT },
  chipText: { fontSize: 12, color: '#3F3F46' },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  totalBox: { backgroundColor: '#F0FDFA', borderRadius: 10, padding: 12, marginTop: 14, alignItems: 'flex-end' },
  totalLabel: { fontSize: 12, color: '#52525B' },
  total: { fontSize: 22, fontWeight: '800', color: '#18181B' },
  hint: { fontSize: 12, color: '#71717A' },
  primary: { backgroundColor: ACCENT, borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 14 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
