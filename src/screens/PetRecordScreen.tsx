/**
 * PetRecordScreen — the pet owner's follow-up page, opened from a private link
 * the clinic sends (xpressvetmarketplace.com/pet/<token>). No login. Shows what
 * is due next, upcoming appointments, visits with medicines and instructions,
 * vaccines, lab results and surgeries, and how to reach the clinic.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../api/client';
import { useTr } from '../i18n/tr';
import LanguagePicker from '../components/LanguagePicker';
import { currentLanguage } from '../i18n';

const ACCENT = '#0F766E';
type Rec = any;

const loc = () => { try { return currentLanguage() || undefined; } catch { return undefined; } };
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtTime = (d?: string | null) => (d ? new Date(d).toLocaleString(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
function ageText(dob?: string | null) {
  if (!dob) return '';
  const m = Math.max(0, Math.floor((Date.now() - new Date(dob).getTime()) / (30.44 * 86400000)));
  return m < 24 ? `${m} mo` : `${Math.floor(m / 12)} yr`;
}
const waLink = (phone: string) => `https://wa.me/${phone.replace(/[^\d]/g, '').replace(/^0/, '234')}`;

export default function PetRecordScreen({ route }: any) {
  const tr = useTr();
  const token = String(route?.params?.token || '');
  const [data, setData] = useState<Rec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setError(null);
      try {
        const res = await apiFetch(`/api/v1/pet-record/${encodeURIComponent(token)}`, { method: 'GET' });
        if (!alive) return;
        if (res.ok && res.body?.data) setData(res.body.data);
        else setError(res.body?.message || tr('This link is not valid or was switched off by the clinic.'));
      } catch {
        if (alive) setError(tr('No internet connection. Please check it and try again.'));
      }
    })();
    return () => { alive = false; };
  }, [token, tries]);

  if (error) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={36} color="#A1A1AA" />
        <Text style={styles.errText}>{error}</Text>
        <Pressable style={styles.btnGhost} onPress={() => setTries((n) => n + 1)}><Text style={styles.btnGhostText}>{tr('Try again')}</Text></Pressable>
      </View>
    );
  }
  if (!data) return <View style={styles.center}><ActivityIndicator color={ACCENT} /></View>;

  const { pet, clinic, visits = [], vaccinations = [], dueSoon = [], labResults = [], surgeries = [], appointments = [] } = data;
  const petLine = [pet.species, pet.breed, pet.sex && String(pet.sex).toLowerCase() !== 'unknown' ? tr(String(pet.sex).charAt(0).toUpperCase() + String(pet.sex).slice(1).toLowerCase()) : null, pet.dob ? ageText(pet.dob) : null, pet.weightKg ? `${pet.weightKg} kg` : null].filter(Boolean).join(' · ');

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      {/* Clinic header */}
      <View style={styles.clinicBar}>
        {clinic?.logoUrl ? <Image source={{ uri: clinic.logoUrl }} style={styles.logo} /> : <View style={[styles.logo, styles.logoBlank]}><Ionicons name="medkit-outline" size={18} color={ACCENT} /></View>}
        <View style={{ flex: 1 }}>
          <Text style={styles.clinicName}>{clinic?.name}</Text>
          {clinic?.address ? <Text style={styles.muted}>{clinic.address}</Text> : null}
        </View>
      </View>

      {/* Pet card */}
      <View style={styles.card}>
        <Text style={styles.kicker}>{tr('Health record')}</Text>
        <Text style={styles.petName}>{pet.name}</Text>
        {petLine ? <Text style={styles.muted}>{petLine}</Text> : null}
        {pet.isGroup && pet.groupCount ? <Text style={styles.muted}>{tr('Flock / herd')}: {pet.groupCount}</Text> : null}
        {pet.allergies ? (
          <View style={styles.alert}><Ionicons name="warning-outline" size={16} color="#B45309" /><Text style={styles.alertText}>{tr('Allergies / alerts')}: {pet.allergies}</Text></View>
        ) : null}
        {clinic?.phone ? (
          <View style={styles.row}>
            <Pressable style={styles.btn} onPress={() => Linking.openURL(waLink(clinic.phone))}>
              <Ionicons name="logo-whatsapp" size={16} color="#fff" /><Text style={styles.btnText}>{tr('Message the clinic')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* What's due */}
      {(dueSoon.length > 0 || appointments.length > 0) && (
        <Section title={tr('Coming up')} icon="calendar-outline">
          {appointments.map((a: any, i: number) => (
            <Line key={`a${i}`} title={fmtTime(a.start)} sub={a.reason ? tr(a.reason) : tr('Appointment')} />
          ))}
          {dueSoon.map((v: any, i: number) => (
            <Line key={`d${i}`} title={v.name} sub={`${v.overdue ? tr('Overdue since') : tr('Due')} ${fmt(v.dueDate)}`} warn={v.overdue} />
          ))}
        </Section>
      )}

      {/* Visits */}
      <Section title={tr('Visits & treatment')} icon="document-text-outline">
        {visits.length === 0 ? <Text style={styles.empty}>{tr('No visits recorded yet.')}</Text> : visits.map((v: any, i: number) => (
          <View key={i} style={styles.entry}>
            <Text style={styles.entryDate}>{fmt(v.date)}</Text>
            {v.reason ? <Text style={styles.entryTitle}>{v.reason}</Text> : null}
            {v.diagnosis ? <Text style={styles.entryText}>{tr('Diagnosis')}: {v.diagnosis}</Text> : null}
            {v.medicines?.length ? (
              <View style={{ marginTop: 6 }}>
                <Text style={styles.label}>{tr('Medicines')}</Text>
                {v.medicines.map((m: any, j: number) => (
                  <Text key={j} style={styles.entryText}>
                    • {m.drug}{m.amount ? ` — ${m.amount} ${m.amountUnit || ''}` : ''}{m.frequency ? ` ${m.frequency}` : ''}{m.durationDays ? ` × ${m.durationDays} ${tr('days')}` : ''}{m.instructions ? `. ${m.instructions}` : ''}
                  </Text>
                ))}
              </View>
            ) : null}
            {v.ownerInstructions ? <View style={styles.note}><Text style={styles.label}>{tr('Instructions for you')}</Text><Text style={styles.entryText}>{v.ownerInstructions}</Text></View> : null}
            {v.followUpDate ? <Text style={styles.followUp}>{tr('Next check')}: {fmt(v.followUpDate)}</Text> : null}
          </View>
        ))}
      </Section>

      {/* Vaccines */}
      <Section title={tr('Vaccines & parasite control')} icon="shield-checkmark-outline">
        {vaccinations.length === 0 ? <Text style={styles.empty}>{tr('No vaccines recorded yet.')}</Text> : vaccinations.map((v: any, i: number) => (
          <Line key={i} title={v.name} sub={`${tr('Given')} ${fmt(v.dateGiven)}${v.nextDueDate ? ` · ${tr('Next')} ${fmt(v.nextDueDate)}` : ''}`} />
        ))}
      </Section>

      {labResults.length > 0 && (
        <Section title={tr('Lab results')} icon="flask-outline">
          {labResults.map((l: any, i: number) => (
            <View key={i} style={styles.entry}>
              <Text style={styles.entryDate}>{fmt(l.date)}</Text>
              <Text style={styles.entryTitle}>{l.testName}</Text>
              {l.results ? <Text style={styles.entryText}>{l.results}</Text> : null}
              {l.referenceRange ? <Text style={styles.muted}>{tr('Reference range')}: {l.referenceRange}</Text> : null}
              {l.attachmentUrl ? <Text style={styles.link} onPress={() => Linking.openURL(l.attachmentUrl)}>{tr('View attachment')}</Text> : null}
            </View>
          ))}
        </Section>
      )}

      {surgeries.length > 0 && (
        <Section title={tr('Surgery')} icon="cut-outline">
          {surgeries.map((s: any, i: number) => (
            <Line key={i} title={s.procedure} sub={`${fmt(s.date)}${s.category ? ` · ${tr(s.category)}` : ''}${s.followUpDate ? ` · ${tr('Next check')} ${fmt(s.followUpDate)}` : ''}`} />
          ))}
        </Section>
      )}

      <View style={styles.langBox}><LanguagePicker /></View>
      <Text style={styles.footer}>{tr('This page is private to you. Please do not share the link.')}</Text>
      <Text style={styles.footer}>Xpress Vet</Text>
    </ScrollView>
  );
}

function Section({ title, icon, children }: any) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <View style={styles.iconBox}><Ionicons name={icon} size={16} color={ACCENT} /></View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}
function Line({ title, sub, warn }: any) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineTitle}>{title}</Text>
      <Text style={[styles.lineSub, warn && { color: '#B91C1C' }]}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FAFAFA' },
  content: { padding: 16, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FAFAFA' },
  errText: { color: '#3F3F46', fontSize: 15, textAlign: 'center', marginVertical: 12, maxWidth: 420 },
  clinicBar: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 12 },
  logo: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E4E4E7' },
  logoBlank: { alignItems: 'center', justifyContent: 'center' },
  clinicName: { fontSize: 16, fontWeight: '700', color: '#18181B' },
  card: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#E4E4E7', padding: 16, marginBottom: 12 },
  kicker: { fontSize: 11, fontWeight: '700', color: '#71717A', textTransform: 'uppercase', letterSpacing: 0.8 },
  petName: { fontSize: 24, fontWeight: '700', color: '#18181B', marginTop: 4 },
  muted: { fontSize: 13, color: '#71717A', marginTop: 2 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFBEB', borderRadius: 8, padding: 10, marginTop: 10, borderWidth: 1, borderColor: '#FDE68A' },
  alertText: { color: '#92400E', fontSize: 13, flex: 1 },
  row: { flexDirection: 'row', marginTop: 12 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: ACCENT, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  btnGhost: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9 },
  btnGhostText: { color: '#18181B', fontWeight: '600' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  iconBox: { width: 28, height: 28, borderRadius: 7, backgroundColor: '#F0FDFA', alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#18181B' },
  entry: { borderTopWidth: 1, borderTopColor: '#F4F4F5', paddingVertical: 10 },
  entryDate: { fontSize: 12, color: '#71717A', fontWeight: '600' },
  entryTitle: { fontSize: 15, fontWeight: '600', color: '#18181B', marginTop: 2 },
  entryText: { fontSize: 14, color: '#3F3F46', marginTop: 3, lineHeight: 20 },
  label: { fontSize: 11, fontWeight: '700', color: '#71717A', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4 },
  note: { backgroundColor: '#F0FDFA', borderRadius: 8, padding: 10, marginTop: 8 },
  followUp: { fontSize: 13, color: ACCENT, fontWeight: '600', marginTop: 8 },
  line: { borderTopWidth: 1, borderTopColor: '#F4F4F5', paddingVertical: 9 },
  lineTitle: { fontSize: 14, fontWeight: '600', color: '#18181B' },
  lineSub: { fontSize: 13, color: '#71717A', marginTop: 2 },
  empty: { fontSize: 13, color: '#A1A1AA' },
  link: { color: ACCENT, fontWeight: '600', marginTop: 6 },
  langBox: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#E4E4E7', paddingHorizontal: 12, marginTop: 4 },
  footer: { textAlign: 'center', color: '#A1A1AA', fontSize: 12, marginTop: 12 },
});
