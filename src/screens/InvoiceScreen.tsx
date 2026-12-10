/**
 * InvoiceScreen.tsx — bill a visit. Services come from the clinic's fee list
 * (consultation, procedures…); drugs come from stock (Inventory), pre-matched
 * to the visit's prescriptions so dispensing takes them off the shelf. The
 * owner can pay in full, part-pay (deposit) or pay later. Saved as a normal
 * Business Suite sale linked to the patient + visit, so receipts, day close,
 * reports and stock levels all stay in one place.
 */
import { useTr } from '../i18n/tr';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Dropdown from '../components/Dropdown';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { money } from '../utils/money';
import type { PatientLite, Visit } from '../utils/casePrint';

const TEAL = '#0D9488';
interface Fee { _id: string; name: string; category?: string; price: number }
interface Product { _id: string; name: string; sellPrice: number; quantity: number; unit?: string; isControlled?: boolean }
interface ServiceLine { name: string; unitPrice: string; quantity: string }
interface DrugLine { productId: string; quantity: string; note?: string }
const METHODS = [['cash', 'Cash'], ['transfer', 'Transfer'], ['card', 'Card / POS'], ['credit', 'Pay later']] as const;

const num = (s: string) => { const n = parseFloat(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const firstWord = (s: string) => s.toLowerCase().split(/[\s\-(,]/)[0];

export default function InvoiceScreen({ route, navigation }: { route: any; navigation: any }) {
  const tr = useTr();
  const patient: PatientLite = route.params.patient;
  const visit: Visit | undefined = route.params.visit;
  const estimate: any = route.params.estimate;

  const [loading, setLoading] = useState(true);
  const [fees, setFees] = useState<Fee[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<ServiceLine[]>([]);
  const [drugs, setDrugs] = useState<DrugLine[]>([]);
  const [discount, setDiscount] = useState(estimate?.discount ? String(estimate.discount) : '');
  const [method, setMethod] = useState<string>('cash');
  const [paid, setPaid] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [f, p] = await Promise.all([
        businessFetch('/api/v1/practice/fees', { method: 'GET' }),
        businessFetch('/api/v1/business/products', { method: 'GET' }),
      ]);
      const feeList: Fee[] = f.ok ? f.body?.data || [] : [];
      const prodList: Product[] = p.ok ? (p.body?.data || []).filter((x: any) => x.isActive !== false) : [];
      setFees(feeList); setProducts(prodList);
      // First load only: pre-fill a consultation and the prescribed drugs.
      setServices((cur) => {
        if (cur.length) return cur;
        if (estimate) return estimate.lines.filter((l: any) => !l.productId).map((l: any) => ({ name: l.name, unitPrice: String(l.unitPrice), quantity: String(l.quantity || 1) }));
        const consult = feeList.find((x) => /consult/i.test(x.name) && !/emergency|re-?check/i.test(x.name));
        return consult ? [{ name: consult.name, unitPrice: String(consult.price || ''), quantity: '1' }] : [];
      });
      setDrugs((cur) => {
        if (cur.length) return cur;
        if (estimate) return estimate.lines.filter((l: any) => l.productId && prodList.some((p) => p._id === l.productId)).map((l: any) => ({ productId: l.productId, quantity: String(l.quantity || 1) }));
        if (!visit?.prescriptions?.length) return cur;
        const out: DrugLine[] = [];
        for (const rx of visit.prescriptions) {
          const w = firstWord(rx.drug);
          const match = prodList.find((pr) => pr.name.toLowerCase().includes(w));
          const qty = parseInt(String(rx.quantity || '').match(/\d+/)?.[0] || '1', 10);
          if (match) out.push({ productId: match._id, quantity: String(qty || 1), note: rx.drug });
        }
        return out;
      });
    } finally { setLoading(false); }
  }, [visit, estimate]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const byId = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);
  const productLabel = (p: Product) => `${p.name} — ${money(p.sellPrice)} (${p.quantity} in stock)`;
  const productOptions = useMemo(() => products.map(productLabel), [products]);

  const servicesTotal = services.reduce((s, l) => s + num(l.unitPrice) * (parseInt(l.quantity, 10) || 0), 0);
  const drugsTotal = drugs.reduce((s, l) => s + (byId.get(l.productId)?.sellPrice || 0) * (parseInt(l.quantity, 10) || 0), 0);
  const subtotal = servicesTotal + drugsTotal;
  const total = Math.max(0, subtotal - num(discount));
  const paidNow = paidTouched ? num(paid) : method === 'credit' ? 0 : total;
  const balance = Math.max(0, total - paidNow);

  const addFee = (label: string) => {
    const f = fees.find((x) => `${x.name} — ${money(x.price)}` === label);
    if (f) setServices((s) => [...s, { name: f.name, unitPrice: String(f.price || ''), quantity: '1' }]);
  };
  const addProduct = (label: string) => {
    const p = products.find((x) => productLabel(x) === label);
    if (p) setDrugs((d) => [...d, { productId: p._id, quantity: '1' }]);
  };

  const save = async () => {
    const svc = services.filter((s) => s.name.trim());
    if (!svc.length && !drugs.length) { showAlert(tr("Nothing to bill"), tr("Add a service or a drug.")); return; }
    if (svc.some((s) => num(s.unitPrice) <= 0)) {
      showAlert(tr("Missing price"), tr("One of the services has no price. Enter it, or set prices once in the Fee List.")); return;
    }
    for (const d of drugs) {
      const p = byId.get(d.productId);
      const q = parseInt(d.quantity, 10) || 0;
      if (!p || q < 1) { showAlert(tr("Check quantities"), tr("Each drug needs a quantity of at least 1.")); return; }
      if (q > p.quantity) { showAlert(tr("Not enough stock"), `${p.name} has only ${p.quantity} in stock. Restock it in Inventory first.`); return; }
    }
    if (paidNow > total) { showAlert(tr("Amount paid"), tr("The amount paid is more than the total.")); return; }
    setSaving(true);
    try {
      const res = await businessFetch('/api/v1/business/sales', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          services: svc.map((s) => ({ name: s.name.trim(), unitPrice: num(s.unitPrice), quantity: parseInt(s.quantity, 10) || 1 })),
          items: drugs.map((d) => ({ productId: d.productId, quantity: parseInt(d.quantity, 10) })),
          discount: num(discount),
          paymentMethod: method,
          amountPaid: paidNow,
          ...(visit ? { treatmentId: visit._id } : { patientId: patient._id }),
          note: `Patient: ${patient.name}${visit?.diagnosis ? ` — ${visit.diagnosis}` : ''}${estimate ? ` (${estimate.number})` : ''}`.slice(0, 200),
        }),
      });
      if (res.ok && res.body?.success) {
        if (estimate) {
          await businessFetch(`/api/v1/practice/estimates/${estimate._id}/status`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'billed', saleId: res.body.data._id }),
          }).catch(() => null);
        }
        navigation.replace('Receipt', { saleId: res.body.data._id });
      }
      else showAlert(tr("Could not save"), res.body?.message || 'Please try again.');
    } catch {
      showAlert(tr("No connection"), tr("Please check your connection and try again."));
    } finally { setSaving(false); }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Bill for {patient.name}</Text>
      <Text style={styles.sub}>{patient.client?.name || ''}{visit ? ` · visit ${new Date(visit.date).toLocaleDateString('en-GB')}` : ''}</Text>

      <View style={styles.rowBetween}>
        <Text style={styles.section}>{tr("Services")}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('FeeList')}><Text style={styles.link}>{tr("Edit fee list")}</Text></TouchableOpacity>
      </View>
      {services.map((l, i) => (
        <View key={i} style={styles.lineRow}>
          <TextInput style={[styles.input, { flex: 3 }]} value={l.name} onChangeText={(t) => setServices((s) => s.map((x, j) => (j === i ? { ...x, name: t } : x)))} />
          <TextInput style={[styles.input, { flex: 1 }]} value={l.quantity} keyboardType="number-pad" onChangeText={(t) => setServices((s) => s.map((x, j) => (j === i ? { ...x, quantity: t } : x)))} />
          <TextInput style={[styles.input, { flex: 2 }]} value={l.unitPrice} placeholder={tr("Price")} keyboardType="decimal-pad" onChangeText={(t) => setServices((s) => s.map((x, j) => (j === i ? { ...x, unitPrice: t } : x)))} />
          <TouchableOpacity onPress={() => setServices((s) => s.filter((_, j) => j !== i))}><Text style={styles.remove}>✕</Text></TouchableOpacity>
        </View>
      ))}
      <Dropdown label={tr("+ Add from fee list")} value="" allowFreeText={false} options={fees.map((f) => `${f.name} — ${money(f.price)}`)} onChange={addFee} placeholder={tr("Pick a service")} />
      <TouchableOpacity onPress={() => setServices((s) => [...s, { name: '', unitPrice: '', quantity: '1' }])}><Text style={styles.link}>{tr("+ Type a one-off service")}</Text></TouchableOpacity>

      <Text style={[styles.section, { marginTop: 18 }]}>{tr("Drugs dispensed (from stock)")}</Text>
      {visit?.prescriptions?.length && !drugs.length ? (
        <Text style={styles.hint}>{tr("None of the prescribed drugs matched a product in Inventory. Pick them below, or add them to Inventory first.")}</Text>
      ) : null}
      {drugs.map((d, i) => {
        const p = byId.get(d.productId);
        return (
          <View key={i} style={styles.drugCard}>
            <Text style={styles.drugName}>{p?.name || 'Product'}{p?.isControlled ? ' · Controlled' : ''}</Text>
            {d.note ? <Text style={styles.hint}>Prescribed: {d.note}</Text> : null}
            <View style={styles.lineRow}>
              <Text style={styles.qtyLbl}>{tr("Qty")}</Text>
              <TextInput style={[styles.input, { flex: 1 }]} value={d.quantity} keyboardType="number-pad" onChangeText={(t) => setDrugs((s) => s.map((x, j) => (j === i ? { ...x, quantity: t } : x)))} />
              <Text style={styles.qtyLbl}>× {money(p?.sellPrice || 0)} · {tr('{n} in stock', { n: p?.quantity ?? 0 })}</Text>
              <TouchableOpacity onPress={() => setDrugs((s) => s.filter((_, j) => j !== i))}><Text style={styles.remove}>✕</Text></TouchableOpacity>
            </View>
          </View>
        );
      })}
      <Dropdown label={tr("+ Add from inventory")} value="" allowFreeText={false} options={productOptions} onChange={addProduct} placeholder={tr("Pick a product")} />

      <View style={styles.totals}>
        <View style={styles.rowBetween}><Text style={styles.tl}>{tr("Subtotal")}</Text><Text style={styles.tv}>{money(subtotal)}</Text></View>
        <View style={styles.rowBetween}>
          <Text style={styles.tl}>{tr("Discount")}</Text>
          <TextInput style={[styles.input, styles.smallInput]} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" placeholder="0" />
        </View>
        <View style={styles.rowBetween}><Text style={styles.grand}>{tr('TOTAL')}</Text><Text style={styles.grand}>{money(total)}</Text></View>
      </View>

      <Text style={styles.section}>{tr("Payment")}</Text>
      <View style={styles.chips}>
        {METHODS.map(([v, l]) => (
          <TouchableOpacity key={v} style={[styles.chip, method === v && styles.chipOn]} onPress={() => { setMethod(v); setPaidTouched(false); }}>
            <Text style={[styles.chipText, method === v && styles.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.rowBetween}>
        <Text style={styles.tl}>{tr("Amount paid now")}</Text>
        <TextInput style={[styles.input, styles.smallInput]} value={paidTouched ? paid : String(paidNow)} keyboardType="decimal-pad"
          onChangeText={(t) => { setPaid(t); setPaidTouched(true); }} />
      </View>
      {balance > 0 ? <Text style={styles.balance}>{tr('Balance owed: {amount} — shows under “Unpaid bills” until paid.', { amount: money(balance) })}</Text> : null}

      <TouchableOpacity style={styles.save} onPress={save} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{tr("Save bill & show receipt")}</Text>}
      </TouchableOpacity>
      <Text style={styles.hint}>{tr("Drugs are taken off your stock (earliest expiry first when batches are tracked).")}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: '#111827' },
  sub: { fontSize: 13, color: '#6B7280', marginBottom: 12 },
  section: { fontSize: 15, fontWeight: '900', color: TEAL, marginBottom: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 10, fontSize: 15, marginBottom: 8, backgroundColor: '#fff' },
  smallInput: { width: 130, textAlign: 'right' },
  remove: { color: '#B91C1C', fontWeight: '800', fontSize: 15, paddingHorizontal: 6, marginBottom: 8 },
  link: { color: TEAL, fontWeight: '800', fontSize: 13, marginBottom: 10 },
  hint: { fontSize: 12, color: '#6B7280', marginBottom: 8 },
  drugCard: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#EEF2F7', padding: 10, marginBottom: 8 },
  drugName: { fontWeight: '800', color: '#111827', marginBottom: 4 },
  qtyLbl: { fontSize: 12, color: '#374151', marginBottom: 8 },
  totals: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#EEF2F7', padding: 12, marginVertical: 14 },
  tl: { fontSize: 14, color: '#374151', fontWeight: '600' },
  tv: { fontSize: 14, color: '#111827', fontWeight: '700' },
  grand: { fontSize: 18, fontWeight: '900', color: '#111827', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#fff' },
  chipOn: { backgroundColor: TEAL, borderColor: TEAL },
  chipText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  chipTextOn: { color: '#fff' },
  balance: { color: '#B91C1C', fontWeight: '800', marginBottom: 10 },
  save: { backgroundColor: TEAL, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 8, marginBottom: 8 },
  saveText: { color: '#fff', fontWeight: '900', fontSize: 16 },
});
