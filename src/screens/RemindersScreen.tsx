/**
 * RemindersScreen — what owners should be reminded about (vaccines, deworming,
 * flea/tick, re-checks, end of medicine courses). One tap opens WhatsApp with
 * a ready message from the vet's own number; then it's ticked as sent.
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { whatsAppLink } from '../utils/casePrint';

const TEAL = '#0D9488';
interface Item { id: string; kind: string; what: string; due: string; patient?: string; species?: string; patientId?: string; client?: string; phone?: string; remindedAt?: string | null; overdue: boolean }
const fmt = (d: string) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const ICON: Record<string, string> = { vaccination: '💉', deworming: '🪱', ectoparasite: '🐜', followup: '🔁', course_end: '💊' };

export function reminderText(i: Item, clinic?: string): string {
  const who = i.patient || 'your pet';
  const greet = `Hello${i.client ? ` ${i.client}` : ''}, this is ${clinic || 'your vet'}.`;
  if (i.kind === 'course_end') return `${greet} ${who}'s medicine course ends around ${fmt(i.due)}. How is ${who} doing? Reply here if you have any concerns.`;
  if (i.kind === 'followup') return `${greet} ${who} is due for a ${i.what} on ${fmt(i.due)}. Reply to confirm a time that suits you.`;
  return `${greet} ${who} is ${i.overdue ? 'overdue' : 'due'} for ${i.what}${i.overdue ? ` (it was due ${fmt(i.due)})` : ` on ${fmt(i.due)}`}. Reply to book a convenient time.`;
}

export default function RemindersScreen({ navigation }: { navigation: any }) {
  const [items, setItems] = useState<Item[]>([]);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [clinic, setClinic] = useState<string | undefined>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await businessFetch(`/api/v1/practice/reminders?days=${days}`, { method: 'GET' });
      if (r.ok) setItems(r.body?.data || []);
      const s = await businessFetch('/api/v1/business/reports/business-profile', { method: 'GET' });
      if (s.ok) setClinic(s.body?.data?.headerName || undefined);
    } finally { setLoading(false); }
  }, [days]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const send = async (i: Item) => {
    await Linking.openURL(whatsAppLink(i.phone, reminderText(i, clinic))).catch(() => {});
    if (i.kind !== 'course_end') {
      businessFetch('/api/v1/practice/reminders/mark', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: i.kind, id: i.id }) })
        .then(() => setItems((xs) => xs.map((x) => (x.id === i.id ? { ...x, remindedAt: new Date().toISOString() } : x)))).catch(() => {});
    }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
      <View style={styles.tabs}>
        {[7, 14, 30].map((d) => (
          <TouchableOpacity key={d} style={[styles.tab, days === d && styles.tabOn]} onPress={() => setDays(d)}>
            <Text style={[styles.tabText, days === d && { color: '#fff' }]}>Next {d} days</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => i.kind + i.id}
        contentContainerStyle={{ padding: 16 }}
        ListHeaderComponent={<Text style={styles.hint}>Overdue items (up to 30 days) are shown in red. Messages go from your own WhatsApp.</Text>}
        ListEmptyComponent={<Text style={styles.empty}>Nothing due. Add next-due dates to vaccines/deworming and follow-up dates to visits.</Text>}
        renderItem={({ item }) => (
          <View style={[styles.card, item.overdue && styles.overdue]}>
            <Text style={styles.title}>{ICON[item.kind] || '📌'} {item.patient || 'Patient'}{item.species ? ` (${item.species})` : ''} — {item.what}</Text>
            <Text style={[styles.meta, item.overdue && { color: '#B91C1C', fontWeight: '800' }]}>{item.overdue ? 'Overdue since' : 'Due'} {fmt(item.due)}</Text>
            <Text style={styles.meta}>{item.client || 'Owner'}{item.phone ? ` · ${item.phone}` : ' · no phone on file'}</Text>
            <View style={styles.actions}>
              {item.phone ? (
                <TouchableOpacity style={[styles.btn, { borderColor: '#25D366' }]} onPress={() => send(item)}>
                  <Text style={[styles.btnText, { color: '#128C7E' }]}>{item.remindedAt ? '✓ Sent — send again' : 'WhatsApp reminder'}</Text>
                </TouchableOpacity>
              ) : null}
              {item.patientId ? (
                <TouchableOpacity style={styles.btn} onPress={() => navigation.navigate('PatientDetail', { patientId: item.patientId })}><Text style={styles.btnText}>Open patient</Text></TouchableOpacity>
              ) : null}
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tabs: { flexDirection: 'row', gap: 8, padding: 12, paddingBottom: 0 },
  tab: { borderWidth: 1, borderColor: TEAL, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  tabOn: { backgroundColor: TEAL },
  tabText: { color: TEAL, fontWeight: '800', fontSize: 12 },
  hint: { color: '#6B7280', fontSize: 12, marginBottom: 10 },
  empty: { color: '#6B7280', textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#EEF2F7' },
  overdue: { borderColor: '#FCA5A5', backgroundColor: '#FFF7F7' },
  title: { fontWeight: '800', color: '#111827' },
  meta: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  btn: { borderWidth: 1, borderColor: TEAL, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  btnText: { color: TEAL, fontWeight: '800', fontSize: 12 },
});
