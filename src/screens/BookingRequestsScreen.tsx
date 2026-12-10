// ─────────────────────────────────────────────────────────────────────────────
// Booking requests — appointments owners asked for from their pet's follow-up
// link. Reception confirms a real time (it goes into the diary and the owner
// sees it on their link) or declines with a short reply.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const ACCENT = '#0F766E';
const TIME_LABEL: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: 'Any time' };
const TIME_DEFAULT: Record<string, string> = { morning: '09:00', afternoon: '13:00', evening: '16:00', any: '10:00' };
const TYPES: [string, string][] = [['consultation', 'Consultation'], ['vaccination', 'Vaccination'], ['recheck', 'Re-check'], ['grooming', 'Grooming'], ['house_call', 'House call'], ['other', 'Other']];
interface Req {
  _id: string; preferredDate: string; timeOfDay: string; reason: string; phone?: string; status: string;
  confirmedStart?: string; reply?: string; handledByName?: string; createdAt: string;
  patient?: { _id: string; name: string; species?: string }; client?: { name?: string; phone?: string };
}
const waLink = (phone: string) => `https://wa.me/${phone.replace(/[^\d]/g, '').replace(/^0/, '234')}`;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function BookingRequestsScreen({ navigation }: any) {
  const tr = useTr();
  const [items, setItems] = useState<Req[]>([]);
  const [all, setAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<Req | null>(null);
  const [mode, setMode] = useState<'accept' | 'decline'>('accept');
  const [day, setDay] = useState(''); const [time, setTime] = useState('10:00');
  const [dur, setDur] = useState('30'); const [type, setType] = useState('consultation');
  const [reply, setReply] = useState(''); const [busy, setBusy] = useState(false);

  const load = useCallback(async (showAll = all) => {
    const res = await businessFetch(`/api/v1/practice/booking-requests${showAll ? '?status=all' : ''}`, { method: 'GET' });
    if (res.ok) setItems(res.body?.data || []);
    setLoading(false); setRefreshing(false);
  }, [all]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const start = (r: Req, m: 'accept' | 'decline') => {
    setOpen(r); setMode(m); setReply('');
    const d = new Date(r.preferredDate); const today = new Date();
    setDay(ymd(d < today ? today : d)); setTime(TIME_DEFAULT[r.timeOfDay] || '10:00'); setDur('30');
    setType(/vacc/i.test(r.reason) ? 'vaccination' : /groom/i.test(r.reason) ? 'grooming' : 'consultation');
  };

  const save = async () => {
    if (!open) return;
    let body: any;
    if (mode === 'accept') {
      const dm = day.match(/^(\d{4})-(\d{2})-(\d{2})$/); const tm = time.match(/^(\d{1,2}):(\d{2})$/);
      if (!dm || !tm || +tm[1] > 23 || +tm[2] > 59) { showAlert(tr('Date and time'), tr('Enter the date as YYYY-MM-DD and the time as HH:MM, e.g. 14:30.')); return; }
      const s = new Date(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2], 0, 0);
      body = { action: 'accept', start: s.toISOString(), durationMin: parseInt(dur, 10) || 30, type, reply: reply.trim() || undefined };
    } else body = { action: 'decline', reply: reply.trim() || undefined };
    setBusy(true);
    try {
      const res = await businessFetch(`/api/v1/practice/booking-requests/${open._id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (res.ok) { setOpen(null); load(); showAlert(mode === 'accept' ? tr('Booked') : tr('Declined'), mode === 'accept' ? tr('It is in the diary. The owner sees the confirmed time on their link.') : tr('The owner sees your reply on their link.')); }
      else showAlert(tr('Could not save'), res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };

  if (loading) return <View style={s.center}><ActivityIndicator color={ACCENT} /></View>;
  const fmtDay = (d: string) => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <View style={{ flex: 1, backgroundColor: '#FAFAFA' }}>
      <FlatList
        data={items}
        keyExtractor={(x) => x._id}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListHeaderComponent={
          <View style={s.tabs}>
            {[[false, 'Waiting'], [true, 'Last 30 days']].map(([v, l]) => (
              <TouchableOpacity key={String(v)} onPress={() => { setAll(v as boolean); setLoading(true); load(v as boolean); }} style={[s.tab, all === v && s.tabOn]}>
                <Text style={[s.tabText, all === v && s.tabTextOn]}>{tr(l as string)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        }
        ListEmptyComponent={<Text style={s.empty}>{tr('No booking requests. Owners can ask for a visit from the follow-up link you send them.')}</Text>}
        renderItem={({ item }) => {
          const phone = item.phone || item.client?.phone;
          return (
            <View style={s.card}>
              <View style={s.row}>
                <Text style={s.title}>{[item.patient?.name, item.patient?.species ? tr(item.patient.species) : null].filter(Boolean).join(' · ')}</Text>
                <Text style={[s.status, item.status === 'accepted' && { color: '#15803D' }, item.status === 'declined' && { color: '#B91C1C' }]}>
                  {tr(item.status === 'open' ? 'Waiting' : item.status === 'accepted' ? 'Booked' : item.status === 'declined' ? 'Declined' : item.status)}
                </Text>
              </View>
              <Text style={s.meta}>{[item.client?.name, phone].filter(Boolean).join(' · ')}</Text>
              <Text style={s.when}>{tr('Asked for')}: {fmtDay(item.preferredDate)}, {tr(TIME_LABEL[item.timeOfDay] || 'Any time')}</Text>
              <Text style={s.reason}>{item.reason}</Text>
              {item.confirmedStart ? <Text style={s.meta}>{tr('Booked for')} {new Date(item.confirmedStart).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{item.handledByName ? ` · ${item.handledByName}` : ''}</Text> : null}
              {item.reply ? <Text style={s.meta}>{tr('Reply')}: {item.reply}</Text> : null}
              <View style={s.btnRow}>
                {item.status === 'open' ? (
                  <>
                    <TouchableOpacity style={s.primary} onPress={() => start(item, 'accept')}><Text style={s.primaryText}>{tr('Confirm a time')}</Text></TouchableOpacity>
                    <TouchableOpacity style={s.ghost} onPress={() => start(item, 'decline')}><Text style={s.ghostText}>{tr('Decline')}</Text></TouchableOpacity>
                  </>
                ) : null}
                {phone ? <TouchableOpacity style={s.ghost} onPress={() => Linking.openURL(waLink(phone))}><Text style={s.ghostText}>{tr('WhatsApp owner')}</Text></TouchableOpacity> : null}
                {item.patient?._id ? <TouchableOpacity style={s.ghost} onPress={() => navigation.navigate('PatientDetail', { patientId: item.patient!._id })}><Text style={s.ghostText}>{tr('Open record')}</Text></TouchableOpacity> : null}
              </View>
            </View>
          );
        }}
      />

      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(null)}>
          <Pressable style={s.sheet}>
            <ScrollView>
              <Text style={s.sheetTitle}>{mode === 'accept' ? tr('Confirm a time') : tr('Decline request')}</Text>
              <Text style={s.meta}>{[open?.patient?.name, open?.reason].filter(Boolean).join(' · ')}</Text>
              {mode === 'accept' ? (
                <>
                  <View style={s.inline}>
                    <TextInput style={[s.input, { flex: 1 }]} placeholder="YYYY-MM-DD" placeholderTextColor="#A1A1AA" value={day} onChangeText={setDay} />
                    <TextInput style={[s.input, { flex: 1 }]} placeholder={tr('HH:MM')} placeholderTextColor="#A1A1AA" value={time} onChangeText={setTime} />
                    <TextInput style={[s.input, { flex: 1 }]} placeholder={tr('Minutes')} placeholderTextColor="#A1A1AA" keyboardType="number-pad" value={dur} onChangeText={setDur} />
                  </View>
                  <View style={s.chips}>
                    {TYPES.map(([k, l]) => (
                      <TouchableOpacity key={k} onPress={() => setType(k)} style={[s.chip, type === k && s.chipOn]}>
                        <Text style={[s.chipText, type === k && s.chipTextOn]}>{tr(l)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}
              <TextInput style={[s.input, { minHeight: 60 }]} multiline maxLength={300} placeholderTextColor="#A1A1AA" value={reply} onChangeText={setReply}
                placeholder={mode === 'accept' ? tr('Note for the owner (optional), e.g. bring the vaccine card') : tr('Reply to the owner, e.g. we are closed that day, please pick Monday')} />
              <View style={s.btnRow}>
                <TouchableOpacity style={s.ghost} onPress={() => setOpen(null)}><Text style={s.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
                <TouchableOpacity style={s.primary} onPress={save} disabled={busy}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{mode === 'accept' ? tr('Book it') : tr('Decline')}</Text>}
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: '#71717A', fontSize: 13, textAlign: 'center', marginTop: 24, paddingHorizontal: 20 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fff' },
  tabOn: { borderColor: ACCENT, backgroundColor: '#F0FDFA' },
  tabText: { fontSize: 13, color: '#3F3F46' }, tabTextOn: { color: ACCENT, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 12, padding: 12, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: '#18181B', flex: 1 },
  status: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  meta: { fontSize: 13, color: '#71717A', marginTop: 3 },
  when: { fontSize: 13, color: ACCENT, fontWeight: '600', marginTop: 6 },
  reason: { fontSize: 14, color: '#27272A', marginTop: 4 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  primary: { backgroundColor: ACCENT, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
  ghost: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  ghostText: { color: '#18181B', fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '90%', width: '100%', maxWidth: 720, alignSelf: 'center' },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: '#18181B' },
  inline: { flexDirection: 'row', gap: 8 },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 10, fontSize: 14, color: '#18181B' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { borderColor: ACCENT, backgroundColor: '#F0FDFA' },
  chipText: { fontSize: 13, color: '#3F3F46' }, chipTextOn: { color: ACCENT, fontWeight: '700' },
});
