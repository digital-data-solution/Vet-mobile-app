/** ControlledRegisterScreen — running register for controlled drugs (ketamine, diazepam, tramadol…). */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { downloadCsv } from '../utils/print';
import { drugRegLabel } from '../utils/money';
import { useTr } from '../i18n/tr';

const TEAL = '#0D9488';
interface Entry { at: string; type: string; change: number; balance: number; by?: string; reason?: string | null; patient?: string | null; client?: string | null }
interface Block { product: { _id: string; name: string; unit?: string; quantity: number; nafdacNo?: string }; entries: Entry[] }
const LABEL: Record<string, string> = { initial: 'Opening stock', restock: 'Received', sale: 'Dispensed', return: 'Returned', adjustment: 'Adjusted', damage: 'Damaged / wasted', clinic_use: 'Administered in clinic' };

export default function ControlledRegisterScreen() {
  const tr = useTr();
  const [data, setData] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await businessFetch('/api/v1/business/controlled-register', { method: 'GET' }); if (r.ok) setData(r.body?.data || []); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const exportCsv = () => {
    const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [`Drug,${drugRegLabel()} reg. no,Date,Entry,Change,Balance,Patient,Owner,By,Note`];
    data.forEach((b) => b.entries.forEach((e) => lines.push([b.product.name, b.product.nafdacNo, new Date(e.at).toLocaleString('en-GB'),
      LABEL[e.type] || e.type, e.change, e.balance, e.patient, e.client, e.by, e.reason].map(q).join(','))));
    downloadCsv('controlled-drug-register.csv', lines.join('\n'));
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#F9FAFB' }} contentContainerStyle={{ padding: 16, paddingBottom: 50 }}>
      {!data.length ? (
        <Text style={styles.empty}>{tr("No controlled drugs yet. In Inventory, open a product (e.g. ketamine, diazepam, tramadol) and tick “Controlled drug”. Every receipt, dispense and adjustment is then logged here with who did it and for which patient.")}</Text>
      ) : (
        <TouchableOpacity style={styles.export} onPress={exportCsv}><Text style={styles.exportText}>{tr("Export register (CSV)")}</Text></TouchableOpacity>
      )}
      {data.map((b) => (
        <View key={b.product._id} style={styles.card}>
          <Text style={styles.title}>{b.product.name}</Text>
          <Text style={styles.meta}>In stock: {b.product.quantity} {b.product.unit || ''}{b.product.nafdacNo ? ` · ${drugRegLabel()} ${b.product.nafdacNo}` : ''}</Text>
          {b.entries.length === 0 ? <Text style={styles.meta}>{tr("No movements yet.")}</Text> : b.entries.slice().reverse().map((e, i) => (
            <View key={i} style={styles.entry}>
              <Text style={styles.entryTop}>{new Date(e.at).toLocaleString('en-GB')} · {LABEL[e.type] || e.type} <Text style={{ color: e.change < 0 ? '#B91C1C' : '#065F46' }}>{e.change > 0 ? '+' : ''}{e.change}</Text> → bal {e.balance}</Text>
              <Text style={styles.entrySub}>{[e.patient && `Patient: ${e.patient}`, e.client && `Owner: ${e.client}`, e.by && `By: ${e.by}`, e.reason].filter(Boolean).join(' · ')}</Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: '#6B7280', lineHeight: 20 },
  export: { borderWidth: 1, borderColor: TEAL, borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginBottom: 12 },
  exportText: { color: TEAL, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#EEF2F7' },
  title: { fontSize: 16, fontWeight: '900', color: '#111827' },
  meta: { color: '#6B7280', fontSize: 12, marginBottom: 6 },
  entry: { borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingVertical: 6 },
  entryTop: { fontSize: 13, color: '#111827', fontWeight: '600' },
  entrySub: { fontSize: 12, color: '#6B7280' },
});
