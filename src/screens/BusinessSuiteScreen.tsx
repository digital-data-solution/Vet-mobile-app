/**
 * BusinessSuiteScreen — the Business Suite's own front door
 * (xpressvetmarketplace.com/business-suite). Clinics, shops and farms that only
 * want the Business Suite sign up here with business name + email + password
 * and go straight in: no vet registration, no verification email, and no
 * marketplace screens afterwards (User.businessOnly).
 */
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../api/supabase';
import { apiFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useAuth } from '../navigation';

const TYPES = [
  { key: 'clinic', label: '🏥 Vet clinic' },
  { key: 'shop', label: '🛒 Pet / agro shop' },
  { key: 'farm', label: '🐄 Farm / kennel' },
];
const COUNTRIES = ['Saudi Arabia', 'United Arab Emirates', 'Nigeria', 'Other'];
const FEATURES = [
  '🧾 Sales, invoices & receipts — print, PDF or WhatsApp',
  '🇸🇦 Saudi ZATCA e-invoices: Arabic/English, QR code, VAT 15%',
  '📦 Stock with expiry dates, low-stock alerts, audit log',
  '🏥 Patient records, diary, reminders, unpaid bills',
  '👥 Staff logins with permissions — see who sold what',
  '📊 Daily close, monthly reports, profit',
];

export default function BusinessSuiteScreen({ navigation }: any) {
  const { refreshSession } = useAuth();
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('clinic');
  const [country, setCountry] = useState('Saudi Arabia');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const signIn = async (addr: string, pw: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: addr, password: pw });
    if (error || !data.session) { showAlert('Sign in failed', error?.message || 'Please check your email and password.'); return; }
    await AsyncStorage.setItem('access_token', data.session.access_token);
    await refreshSession(); // navigator switches to the Business Suite
  };

  const submit = async () => {
    const addr = email.trim().toLowerCase();
    if (!addr || !password) { showAlert('Missing details', 'Enter your email and password.'); return; }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const r = await apiFetch('/api/v1/business/signup', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ businessName: businessName.trim(), businessType, country, phone: phone.trim(), email: addr, password }),
        });
        if (!(r.ok && r.body?.success)) {
          if (r.body?.code === 'EXISTS') setMode('signin');
          showAlert('Could not sign up', r.body?.message || 'Please try again.');
          return;
        }
      }
      await signIn(addr, password);
    } catch {
      showAlert('Network error', 'Please check your connection and try again.');
    } finally { setBusy(false); }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.wrap}>
      <Text style={styles.brand}>Xpress Vet</Text>
      <Text style={styles.title}>Business Suite</Text>
      <Text style={styles.titleAr}>نظام إدارة العيادات والمتاجر</Text>
      <Text style={styles.lead}>Run your clinic, shop or farm from one place. Works on any laptop or phone browser — nothing to install.</Text>
      <View style={styles.card}>
        {FEATURES.map((f) => <Text key={f} style={styles.feature}>{f}</Text>)}
        <Text style={styles.free}>First 30 days free · no card needed</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.tabs}>
          <Pressable style={[styles.tab, mode === 'signup' && styles.tabOn]} onPress={() => setMode('signup')}><Text style={[styles.tabText, mode === 'signup' && styles.tabTextOn]}>Create account</Text></Pressable>
          <Pressable style={[styles.tab, mode === 'signin' && styles.tabOn]} onPress={() => setMode('signin')}><Text style={[styles.tabText, mode === 'signin' && styles.tabTextOn]}>Sign in</Text></Pressable>
        </View>
        {mode === 'signup' ? (
          <>
            <Text style={styles.label}>Business name</Text>
            <TextInput style={styles.input} value={businessName} onChangeText={setBusinessName} placeholder="e.g. Al Noor Veterinary Clinic" placeholderTextColor="#9CA3AF" />
            <Text style={styles.label}>Type of business</Text>
            <View style={styles.chips}>{TYPES.map((t) => (
              <Pressable key={t.key} style={[styles.chip, businessType === t.key && styles.chipOn]} onPress={() => setBusinessType(t.key)}><Text style={[styles.chipText, businessType === t.key && styles.chipTextOn]}>{t.label}</Text></Pressable>
            ))}</View>
            <Text style={styles.label}>Country</Text>
            <View style={styles.chips}>{COUNTRIES.map((c) => (
              <Pressable key={c} style={[styles.chip, country === c && styles.chipOn]} onPress={() => setCountry(c)}><Text style={[styles.chipText, country === c && styles.chipTextOn]}>{c}</Text></Pressable>
            ))}</View>
            <Text style={styles.label}>Phone (optional)</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone number" placeholderTextColor="#9CA3AF" />
          </>
        ) : null}
        <Text style={styles.label}>Email</Text>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@clinic.com" placeholderTextColor="#9CA3AF" />
        <Text style={styles.label}>Password{mode === 'signup' ? ' (8+ characters)' : ''}</Text>
        <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" placeholderTextColor="#9CA3AF" />
        <TouchableOpacity style={styles.btn} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{mode === 'signup' ? 'Start free — 30 days' : 'Sign in'}</Text>}
        </TouchableOpacity>
        <Pressable onPress={() => navigation.navigate('StaffLogin')} style={{ marginTop: 12 }}>
          <Text style={styles.link}>Staff member? Sign in with your username</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const ACCENT = '#4338CA';
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F5F3FF' },
  wrap: { padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  brand: { color: '#EA580C', fontWeight: '800', fontSize: 16, textAlign: 'center', marginTop: 12 },
  title: { fontSize: 30, fontWeight: '900', color: '#1E1B4B', textAlign: 'center' },
  titleAr: { fontSize: 16, color: '#4338CA', textAlign: 'center', marginTop: 2 },
  lead: { color: '#4B5563', textAlign: 'center', marginTop: 10, marginBottom: 14, fontSize: 15 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: '#E0E7FF' },
  feature: { fontSize: 14, color: '#111827', paddingVertical: 4 },
  free: { marginTop: 8, fontWeight: '800', color: '#059669' },
  tabs: { flexDirection: 'row', backgroundColor: '#EEF2FF', borderRadius: 10, padding: 4, marginBottom: 10 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  tabOn: { backgroundColor: '#fff' },
  tabText: { color: '#6B7280', fontWeight: '700' },
  tabTextOn: { color: ACCENT },
  label: { fontSize: 12, fontWeight: '700', color: '#374151', marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, fontSize: 15, backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F3F4F6' },
  chipOn: { backgroundColor: ACCENT },
  chipText: { color: '#374151', fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  btn: { backgroundColor: ACCENT, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  link: { color: ACCENT, textAlign: 'center', fontWeight: '600' },
});
