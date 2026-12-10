/** OutstandingScreen — every unpaid / part-paid bill, with one-tap payment + WhatsApp reminder. */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { money } from '../utils/money';
import { whatsAppLink } from '../utils/casePrint';
import RecordPaymentModal from '../components/RecordPaymentModal';
import { useTr } from '../i18n/tr';

const TEAL = '#0D9488';
interface Row { _id: string; total: number; amountPaid: number; balance: number; createdAt: string; customerName?: string; customerPhone?: string; patient?: { name?: string } }

export default function OutstandingScreen({ navigation }: { navigation: any }) {
  const tr = useTr();
  const [rows, setRows] = useState<Row[]>([]);
  const [owed, setOwed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState<Row | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await businessFetch('/api/v1/practice/outstanding', { method: 'GET' });
      if (r.ok) { setRows(r.body?.data || []); setOwed(r.body?.totalOwed || 0); }
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remind = (r: Row) => {
    const text = `Hello ${r.customerName || ''}, this is a gentle reminder of the balance of ${money(r.balance)} for ${r.patient?.name ? `${r.patient.name}'s` : 'your pet’s'} treatment on ${new Date(r.createdAt).toLocaleDateString('en-GB')}. Thank you.`;
    Linking.openURL(whatsAppLink(r.customerPhone, text)).catch(() => {});
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
      <View style={styles.head}><Text style={styles.headText}>Owed to you: {money(owed)}</Text><Text style={styles.headSub}>{rows.length} bill{rows.length === 1 ? '' : 's'}</Text></View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r._id}
        contentContainerStyle={{ padding: 16 }}
        ListEmptyComponent={<Text style={styles.empty}>{tr("No unpaid bills.")}</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.name}>{item.customerName || 'Customer'}{item.patient?.name ? ` · ${item.patient.name}` : ''}</Text>
            <Text style={styles.meta}>{new Date(item.createdAt).toLocaleDateString('en-GB')} · total {money(item.total)} · paid {money(item.amountPaid)}</Text>
            <Text style={styles.bal}>{tr('Balance')} {money(item.balance)}</Text>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.btn} onPress={() => setPaying(item)}><Text style={styles.btnText}>{tr("Record payment")}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btn} onPress={() => navigation.navigate('Receipt', { saleId: item._id })}><Text style={styles.btnText}>{tr("Bill")}</Text></TouchableOpacity>
              {item.customerPhone ? <TouchableOpacity style={[styles.btn, { borderColor: '#25D366' }]} onPress={() => remind(item)}><Text style={[styles.btnText, { color: '#128C7E' }]}>{tr("WhatsApp")}</Text></TouchableOpacity> : null}
            </View>
          </View>
        )}
      />
      <RecordPaymentModal sale={paying} onClose={() => setPaying(null)} onSaved={load} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  head: { backgroundColor: '#FEF2F2', padding: 16, borderBottomWidth: 1, borderBottomColor: '#FECACA' },
  headText: { fontSize: 20, fontWeight: '900', color: '#991B1B' },
  headSub: { color: '#991B1B' },
  empty: { textAlign: 'center', color: '#6B7280', marginTop: 40 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#EEF2F7' },
  name: { fontWeight: '800', color: '#111827' },
  meta: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  bal: { color: '#B91C1C', fontWeight: '900', fontSize: 16, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  btn: { borderWidth: 1, borderColor: TEAL, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  btnText: { color: TEAL, fontWeight: '800', fontSize: 12 },
});
