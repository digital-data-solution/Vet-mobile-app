/**
 * StoreReportScreen.tsx — where the store went: per item, what came in, what
 * was sold, used in the clinic, damaged or written off, with the cost of
 * clinic use and losses. The owner's answer to "where is my stock going?".
 */
import { useTr } from '../i18n/tr';
import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { money } from '../utils/money';

interface Row { _id: string; name: string; unit?: string; onHand: number; isControlled?: boolean; cameIn: number; sold: number; clinicUse: number; damaged: number; adjusted: number; returned: number; clinicUseCost: number; lostCost: number }
interface Report { from: string; to: string; items: Row[]; totals: { clinicUseCost: number; lostCost: number; clinicUseEntries: number; onPatients: number; generalUse: number } }

const RANGES = [
  { key: 'today', label: 'Today' }, { key: 'month', label: 'This month' }, { key: 'last', label: 'Last month' }, { key: '90', label: 'Last 90 days' },
] as const;
function range(k: string) {
  const now = new Date();
  if (k === 'today') return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate()), to: now };
  if (k === 'last') return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1) };
  if (k === '90') return { from: new Date(now.getTime() - 90 * 864e5), to: now };
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now };
}
const n = (x: number) => (Math.round(x * 100) / 100).toString();

export default function StoreReportScreen() {
  const tr = useTr();
  const [k, setK] = useState<string>('month');
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (key: string) => {
    setLoading(true);
    try {
      const { from, to } = range(key);
      const res = await businessFetch(`/api/v1/business/store-report?from=${from.toISOString()}&to=${to.toISOString()}`, { method: 'GET' });
      if (res.ok) setData(res.body?.data || null);
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(k); }, [load, k]));

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      <View style={styles.chips}>
        {RANGES.map((r) => (
          <TouchableOpacity key={r.key} style={[styles.chip, k === r.key && styles.chipOn]} onPress={() => setK(r.key)}>
            <Text style={[styles.chipText, k === r.key && styles.chipTextOn]}>{tr(r.label)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? <ActivityIndicator color="#0F766E" style={{ marginTop: 30 }} /> : data ? (
        <>
          <View style={styles.tiles}>
            <View style={styles.tile}><Text style={styles.tileVal}>{money(data.totals.clinicUseCost)}</Text><Text style={styles.tileLbl}>{tr("Used in clinic (cost)")}</Text></View>
            <View style={styles.tile}><Text style={[styles.tileVal, { color: '#DC2626' }]}>{money(data.totals.lostCost)}</Text><Text style={styles.tileLbl}>{tr("Damaged / missing")}</Text></View>
            <View style={styles.tile}><Text style={styles.tileVal}>{data.totals.onPatients} / {data.totals.generalUse}</Text><Text style={styles.tileLbl}>{tr("On patients / general use")}</Text></View>
          </View>
          <Text style={styles.hint}>{tr("“Missing” = counts corrected downwards in a stock check. Each line below shows where every unit went; tap Audit Log for who did it.")}</Text>
          {data.items.length ? data.items.map((r) => (
            <View key={r._id} style={styles.row}>
              <Text style={styles.name}>{r.isControlled ? '🔒 ' : ''}{r.name} <Text style={styles.onHand}>· {n(r.onHand)} {r.unit || ''} {tr('in store now')}</Text></Text>
              <View style={styles.cells}>
                <Cell l={tr("Came in")} v={r.cameIn} c="#059669" />
                <Cell l={tr("Sold")} v={r.sold} />
                <Cell l={tr("Clinic use")} v={r.clinicUse} c="#0F766E" />
                <Cell l={tr("Damaged")} v={r.damaged} c="#B45309" />
                <Cell l={tr("Count fix")} v={r.adjusted} c={r.adjusted < 0 ? '#DC2626' : undefined} signed />
              </View>
              {(r.clinicUseCost || r.lostCost) ? <Text style={styles.costLine}>{r.clinicUseCost ? `${tr('Clinic use')} ${money(r.clinicUseCost)}` : ''}{r.clinicUseCost && r.lostCost ? ' · ' : ''}{r.lostCost ? `${tr('Lost')} ${money(r.lostCost)}` : ''}</Text> : null}
            </View>
          )) : <Text style={styles.empty}>{tr("No stock moved in this period.")}</Text>}
        </>
      ) : <Text style={styles.empty}>{tr("Could not load the report.")}</Text>}
    </ScrollView>
  );
}
function Cell({ l, v, c, signed }: { l: string; v: number; c?: string; signed?: boolean }) {
  return (
    <View style={styles.cell}>
      <Text style={[styles.cellVal, c ? { color: c } : null]}>{signed && v > 0 ? '+' : ''}{n(v)}</Text>
      <Text style={styles.cellLbl}>{l}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB' },
  chipOn: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  chipText: { color: '#374151', fontWeight: '700' },
  chipTextOn: { color: '#fff' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14, flexWrap: 'wrap' },
  tile: { flex: 1, minWidth: 140, backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  tileVal: { fontSize: 18, fontWeight: '900', color: '#0F766E' },
  tileLbl: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  hint: { color: '#6B7280', fontSize: 12, marginVertical: 10 },
  row: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  name: { fontWeight: '800', color: '#111827' },
  onHand: { fontWeight: '400', color: '#6B7280', fontSize: 12 },
  cells: { flexDirection: 'row', marginTop: 8 },
  cell: { flex: 1, alignItems: 'center' },
  cellVal: { fontWeight: '900', color: '#111827' },
  cellLbl: { fontSize: 11, color: '#6B7280' },
  costLine: { marginTop: 6, color: '#374151', fontSize: 12 },
  empty: { color: '#6B7280', padding: 12 },
});
