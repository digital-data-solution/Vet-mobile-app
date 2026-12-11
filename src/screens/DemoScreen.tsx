/**
 * DemoScreen — xpressvetmarketplace.com/demo (Nigeria) and /demo/sa (Saudi Arabia).
 * A shared sample clinic with made-up data, refilled every day. The visitor
 * picks a role (owner, reception, vet, lab, cashier) and sees exactly what that
 * person in their own clinic would see. No email, no password.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiFetch } from '../api/client';
import { setStaffSession } from '../utils/businessSession';
import { useTr } from '../i18n/tr';
import i18n, { setLanguage } from '../i18n';

const ROLES: { key: string; icon: string; title: string; desc: string }[] = [
  { key: 'owner', icon: '👑', title: 'Clinic owner', desc: 'Everything: money, reports, stock, staff and all records' },
  { key: 'reception', icon: '🛎️', title: 'Receptionist', desc: 'Clients and pets, check-in, diary, booking requests' },
  { key: 'nurse', icon: '💉', title: 'Nurse / vet technician', desc: 'Vitals, ward care notes and patient flow' },
  { key: 'vet', icon: '🩺', title: 'Veterinarian', desc: 'Visits, prescriptions, vaccines, ward, lab orders, certificates' },
  { key: 'lab', icon: '🔬', title: 'Lab technician', desc: 'Lab queue and results only' },
  { key: 'cashier', icon: '💵', title: 'Cashier', desc: 'Sales and payments only' },
];

export default function DemoScreen({ route }: any) {
  const tr = useTr();
  const asked = String(route?.params?.country || '').toUpperCase();
  const initial: 'NG' | 'SA' | 'GH' = asked === 'SA' || asked === 'GH' ? asked : 'NG';
  const [country, setCountry] = useState<'NG' | 'SA' | 'GH'>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (role: string) => {
    setBusy(role); setError(null);
    try {
      const res = await apiFetch('/api/v1/business/demo/start', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ country, role }),
      });
      if (res.ok && res.body?.data?.token) {
        if (country === 'SA' && !String(i18n.language || '').startsWith('ar')) { try { await setLanguage('ar'); } catch {} }
        await setStaffSession({ staffToken: res.body.data.token, staff: res.body.data.staff });
        if (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/demo')) window.location.replace('/Business');
      } else {
        setError(res.body?.message || tr('The demo could not be opened. Please try again.'));
      }
    } catch {
      setError(tr('No internet connection. Please check it and try again.'));
    } finally { setBusy(null); }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>{tr('Try the demo clinic')}</Text>
      <Text style={styles.sub}>{tr('A sample clinic with made-up clients, pets, stock and bills. Pick a role to see exactly what that person in your clinic would see. Anything you add is cleared every day.')}</Text>

      <View style={styles.toggle}>
        {(['NG', 'GH', 'SA'] as const).map((c) => (
          <Pressable key={c} onPress={() => setCountry(c)} style={[styles.tog, country === c && styles.togOn]}>
            <Text style={[styles.togText, country === c && styles.togTextOn]}>{c === 'NG' ? tr('Nigeria (₦)') : c === 'GH' ? tr('Ghana (GH₵)') : tr('Saudi Arabia (SR, VAT)')}</Text>
          </Pressable>
        ))}
      </View>

      {ROLES.map((r) => (
        <Pressable key={r.key} onPress={() => !busy && open(r.key)} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
          <Text style={styles.icon}>{r.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{tr(r.title)}</Text>
            <Text style={styles.cardDesc}>{tr(r.desc)}</Text>
          </View>
          {busy === r.key ? <ActivityIndicator color="#4338CA" /> : <Text style={styles.arrow}>›</Text>}
        </Pressable>
      ))}

      {busy ? <Text style={styles.wait}>{tr('Preparing the demo clinic… this can take a few seconds.')}</Text> : null}
      {error ? <Text style={styles.err}>{error}</Text> : null}
      <Text style={styles.note}>{tr('Want your own clinic with your own data? After the demo, start a free trial from the Business Suite page.')}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F9FAFB' },
  wrap: { padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#111827', marginTop: 12 },
  sub: { color: '#4B5563', marginTop: 8, marginBottom: 16, lineHeight: 20 },
  toggle: { flexDirection: 'row', backgroundColor: '#E5E7EB', borderRadius: 10, padding: 4, marginBottom: 16 },
  tog: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  togOn: { backgroundColor: '#fff' },
  togText: { color: '#4B5563', fontWeight: '600' },
  togTextOn: { color: '#4338CA', fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#E5E7EB' },
  icon: { fontSize: 26, marginRight: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  cardDesc: { color: '#6B7280', marginTop: 2, fontSize: 13 },
  arrow: { fontSize: 26, color: '#9CA3AF', marginLeft: 8 },
  wait: { color: '#4338CA', textAlign: 'center', marginTop: 8 },
  err: { color: '#B91C1C', textAlign: 'center', marginTop: 8 },
  note: { color: '#6B7280', textAlign: 'center', marginTop: 16, fontSize: 12 },
});
