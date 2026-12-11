/**
 * OwnerUpdateBox — on the owner's pet link: "How is <pet> doing?"
 *
 * The owner picks better / same / worse, how the pet is eating, writes a short
 * note and can add one photo (e.g. the wound after surgery). It goes to the
 * clinic's inbox; it never changes the vet's notes. The clinic's reply shows
 * here. Urgent problems: the box tells the owner to call/message the clinic.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { getBackendUrl } from '../api/client';
import { useTr } from '../i18n/tr';

const ACCENT = '#0F766E';
const OVERALL: [string, string][] = [['better', 'Better'], ['same', 'About the same'], ['worse', 'Worse']];
const EATING: [string, string][] = [['normal', 'Eating normally'], ['less', 'Eating less'], ['not_eating', 'Not eating']];

export default function OwnerUpdateBox({ token, petName, updates, onSent, fmt }: { token: string; petName: string; updates: any[]; onSent: () => void; fmt: (d: any) => string }) {
  const tr = useTr();
  const [overall, setOverall] = useState<string | null>(null);
  const [eating, setEating] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets?.[0]) return;
    // Shrink before sending: phones on mobile data, and the clinic only needs to see it.
    const small = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 1280 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
    setPhoto(small.uri);
  };

  const send = async () => {
    if (!overall) { setMsg({ ok: false, text: tr('Please choose how {name} is doing.', { name: petName }) }); return; }
    setBusy(true); setMsg(null);
    try {
      const fd = new FormData();
      fd.append('overall', overall);
      if (eating) fd.append('eating', eating);
      if (note.trim()) fd.append('note', note.trim());
      if (photo) {
        if (Platform.OS === 'web') { const blob = await (await fetch(photo)).blob(); fd.append('photo', blob, 'photo.jpg'); }
        else fd.append('photo', { uri: photo, name: 'photo.jpg', type: 'image/jpeg' } as any);
      }
      const res = await fetch(`${getBackendUrl()}/api/v1/pet-record/${encodeURIComponent(token)}/updates`, { method: 'POST', body: fd });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        setMsg({ ok: true, text: tr('Sent. The clinic will read it and reply here.') });
        setOverall(null); setEating(null); setNote(''); setPhoto(null); onSent();
      } else setMsg({ ok: false, text: body?.message || tr('Could not send. Please try again.') });
    } catch {
      setMsg({ ok: false, text: tr('No internet connection. Please check it and try again.') });
    } finally { setBusy(false); }
  };

  const chips = (list: [string, string][], val: string | null, set: (v: string | null) => void) => (
    <View style={st.chipRow}>
      {list.map(([k, label]) => (
        <Pressable key={k} onPress={() => set(val === k ? null : k)} style={[st.chip, val === k && st.chipOn]}>
          <Text style={[st.chipText, val === k && st.chipTextOn]}>{tr(label)}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={st.card}>
      <View style={st.head}>
        <View style={st.iconBox}><Ionicons name="chatbubble-ellipses-outline" size={16} color={ACCENT} /></View>
        <Text style={st.title}>{tr('How is {name} doing?', { name: petName })}</Text>
      </View>
      <Text style={st.muted}>{tr('Tell the clinic how things are going at home. A vet or nurse will read it. For an emergency, call or message the clinic now.')}</Text>
      {chips(OVERALL, overall, setOverall)}
      {chips(EATING, eating, setEating)}
      <TextInput style={st.input} placeholder={tr('Anything else? (e.g. vomiting, the wound, medicines given)')} placeholderTextColor="#A1A1AA" value={note} onChangeText={setNote} maxLength={1000} multiline />
      <View style={st.row}>
        <Pressable style={st.ghost} onPress={pick}><Ionicons name="camera-outline" size={16} color="#18181B" /><Text style={st.ghostText}>{photo ? tr('Change photo') : tr('Add a photo')}</Text></Pressable>
        {photo ? <Pressable onPress={() => setPhoto(null)}><Image source={{ uri: photo }} style={st.thumb} /></Pressable> : null}
      </View>
      <Pressable style={[st.btn, busy && { opacity: 0.6 }]} onPress={send} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnText}>{tr('Send to the clinic')}</Text>}
      </Pressable>
      {msg ? <Text style={[st.msg, { color: msg.ok ? ACCENT : '#B91C1C' }]}>{msg.text}</Text> : null}

      {updates.length ? <Text style={[st.label, { marginTop: 14 }]}>{tr('Your updates')}</Text> : null}
      {updates.map((u: any) => (
        <View key={u._id} style={st.entry}>
          <Text style={st.date}>{fmt(u.createdAt)} · {tr(OVERALL.find((o) => o[0] === u.overall)?.[1] || '')}{u.eating ? ` · ${tr(EATING.find((o) => o[0] === u.eating)?.[1] || '')}` : ''}</Text>
          {u.note ? <Text style={st.text}>{u.note}</Text> : null}
          {u.photoUrl ? <Image source={{ uri: u.photoUrl }} style={st.photo} /> : null}
          {u.reply
            ? <View style={st.reply}><Text style={st.label}>{tr('Clinic reply')}</Text><Text style={st.text}>{u.reply}</Text></View>
            : <Text style={st.muted}>{u.status === 'seen' ? tr('Read by the clinic') : tr('Waiting for the clinic to read it')}</Text>}
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#E4E4E7', padding: 16, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  iconBox: { width: 28, height: 28, borderRadius: 7, backgroundColor: '#F0FDFA', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: '#18181B', flex: 1 },
  muted: { fontSize: 13, color: '#71717A', marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fff' },
  chipOn: { borderColor: ACCENT, backgroundColor: '#F0FDFA' },
  chipText: { fontSize: 13, color: '#3F3F46' }, chipTextOn: { color: ACCENT, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, padding: 10, marginTop: 10, minHeight: 60, color: '#18181B', textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  ghost: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  ghostText: { color: '#18181B', fontWeight: '600' },
  thumb: { width: 48, height: 48, borderRadius: 6 },
  btn: { backgroundColor: ACCENT, borderRadius: 8, paddingVertical: 11, alignItems: 'center', marginTop: 12 },
  btnText: { color: '#fff', fontWeight: '700' },
  msg: { marginTop: 8, fontSize: 13, fontWeight: '600' },
  label: { fontSize: 11, fontWeight: '700', color: '#71717A', textTransform: 'uppercase', letterSpacing: 0.6 },
  entry: { borderTopWidth: 1, borderTopColor: '#F4F4F5', paddingVertical: 10 },
  date: { fontSize: 12, color: '#71717A', fontWeight: '600' },
  text: { fontSize: 14, color: '#3F3F46', marginTop: 3, lineHeight: 20 },
  photo: { width: 160, height: 120, borderRadius: 8, marginTop: 6 },
  reply: { backgroundColor: '#F0FDFA', borderRadius: 8, padding: 10, marginTop: 6 },
});
