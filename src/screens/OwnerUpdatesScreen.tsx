/**
 * OwnerUpdatesScreen — the clinic's inbox of "How is <pet> doing?" notes that
 * owners send from their pet link. A vet or nurse reads it, can reply (the
 * owner sees it on the link) and can add it to the record as "owner reported".
 * Worse / not eating come first. Owner, doctors and nursing staff only.
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const ACCENT = '#0F766E';
const OVERALL: Record<string, string> = { better: 'Better', same: 'About the same', worse: 'Worse' };
const EATING: Record<string, string> = { normal: 'Eating normally', less: 'Eating less', not_eating: 'Not eating' };
const rank = (u: any) => (u.status === 'new' ? 0 : 10) + (u.overall === 'worse' || u.eating === 'not_eating' ? 0 : 1);

export default function OwnerUpdatesScreen({ navigation }: any) {
  const tr = useTr();
  const [tab, setTab] = useState<'new' | 'all'>('new');
  const [items, setItems] = useState<any[]>([]);
  const [newCount, setNewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (which = tab) => {
    const r = await businessFetch(`/api/v1/practice/owner-updates${which === 'all' ? '?status=all' : ''}`, { method: 'GET' });
    if (r.ok) { setItems([...(r.body?.data || [])].sort((a, b) => rank(a) - rank(b))); setNewCount(r.body?.newCount || 0); }
    else showAlert(tr('Not allowed'), r.body?.message || '');
    setLoading(false); setRefreshing(false);
  }, [tab, tr]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const act = async (u: any, addToRecord: boolean) => {
    setBusy(u._id);
    try {
      const r = await businessFetch(`/api/v1/practice/owner-updates/${u._id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reply: reply[u._id] || '', addToRecord }) });
      if (r.ok) { setReply({ ...reply, [u._id]: '' }); if (addToRecord) showAlert(tr('Added to the record'), tr('Saved in the visit history as "Owner update (remote)".')); load(); }
      else showAlert(tr('Could not save'), r.body?.message || '');
    } finally { setBusy(null); }
  };

  if (loading) return <View style={st.center}><ActivityIndicator color={ACCENT} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
      <View style={st.tabs}>
        {(['new', 'all'] as const).map((k) => (
          <Pressable key={k} onPress={() => { setTab(k); setLoading(true); load(k); }} style={[st.tab, tab === k && st.tabOn]}>
            <Text style={[st.tabText, tab === k && st.tabTextOn]}>{k === 'new' ? `${tr('New')} · ${newCount}` : tr('Last 60 days')}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
        <Text style={st.help}>{tr('Notes owners send from their pet link. Nothing changes in the record until you add it. Your reply shows on the owner\'s link.')}</Text>
        {items.length === 0 ? <Text style={st.empty}>{tr('No owner updates.')}</Text> : null}
        {items.map((u) => {
          const urgent = u.overall === 'worse' || u.eating === 'not_eating';
          return (
            <View key={u._id} style={[st.card, urgent && st.cardUrgent]}>
              <View style={st.rowBetween}>
                <Text style={st.pet}>{u.patient?.name || tr('Patient')}{u.patient?.species ? ` · ${u.patient.species}` : ''}</Text>
                <Text style={st.date}>{new Date(u.createdAt).toLocaleString()}</Text>
              </View>
              <Text style={st.meta}>{u.client?.name || ''}</Text>
              <Text style={[st.status, urgent && { color: '#B91C1C' }]}>{tr(OVERALL[u.overall] || '')}{u.eating ? ` · ${tr(EATING[u.eating])}` : ''}</Text>
              {u.note ? <Text style={st.note}>{u.note}</Text> : null}
              {u.photoUrl ? <Pressable onPress={() => Linking.openURL(u.photoUrl)}><Image source={{ uri: u.photoUrl }} style={st.photo} /></Pressable> : null}
              {u.reply ? <View style={st.replied}><Text style={st.label}>{tr('Reply by {name}', { name: u.repliedByName || '—' })}</Text><Text style={st.note}>{u.reply}</Text></View> : null}
              {u.status === 'seen' && !u.reply ? <Text style={st.meta}>{tr('Read by {name}', { name: u.seenByName || '—' })}</Text> : null}
              {u.record ? <Text style={st.inRecord}>✓ {tr('In the record')}</Text> : null}
              <TextInput style={st.input} value={reply[u._id] || ''} onChangeText={(v) => setReply({ ...reply, [u._id]: v })} placeholder={tr('Reply to the owner (optional)')} placeholderTextColor="#9CA3AF" multiline maxLength={1000} />
              <View style={st.actions}>
                <TouchableOpacity style={[st.btn, st.btnMain]} onPress={() => act(u, false)} disabled={busy === u._id}>
                  {busy === u._id ? <ActivityIndicator color="#fff" /> : <Text style={[st.btnText, { color: '#fff' }]}>{reply[u._id]?.trim() ? tr('Send reply') : u.status === 'new' ? tr('Mark as read') : tr('Save')}</Text>}
                </TouchableOpacity>
                {!u.record ? <TouchableOpacity style={st.btn} onPress={() => act(u, true)} disabled={busy === u._id}><Text style={st.btnText}>{tr('Add to record')}</Text></TouchableOpacity> : null}
                {u.patient?._id ? <TouchableOpacity style={st.btn} onPress={() => navigation.navigate('PatientDetail', { patientId: u.patient._id })}><Text style={st.btnText}>{tr('Open record')}</Text></TouchableOpacity> : null}
                {u.client?.phone ? <TouchableOpacity style={st.btn} onPress={() => Linking.openURL(`https://wa.me/${String(u.client.phone).replace(/\D/g, '')}`)}><Text style={st.btnText}>WhatsApp</Text></TouchableOpacity> : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#E5E7EB' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' }, tabOn: { borderBottomWidth: 3, borderColor: ACCENT },
  tabText: { color: '#6B7280', fontWeight: '600' }, tabTextOn: { color: ACCENT, fontWeight: '800' },
  help: { color: '#6B7280', fontSize: 12, marginBottom: 10 },
  empty: { color: '#6B7280', textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  cardUrgent: { borderColor: '#FCA5A5', backgroundColor: '#FFFBFB' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  pet: { fontSize: 16, fontWeight: '800', color: '#111827', flexShrink: 1 },
  date: { fontSize: 12, color: '#6B7280' },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  status: { fontSize: 14, fontWeight: '700', color: ACCENT, marginTop: 6 },
  note: { fontSize: 14, color: '#374151', marginTop: 4, lineHeight: 20 },
  photo: { width: 200, height: 150, borderRadius: 8, marginTop: 8 },
  replied: { backgroundColor: '#F0FDFA', borderRadius: 8, padding: 8, marginTop: 8 },
  label: { fontSize: 11, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase' },
  inRecord: { color: '#166534', fontWeight: '700', marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, padding: 8, marginTop: 10, minHeight: 44, color: '#111827' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  btnMain: { backgroundColor: ACCENT, borderColor: ACCENT },
  btnText: { fontWeight: '700', color: '#374151' },
});
