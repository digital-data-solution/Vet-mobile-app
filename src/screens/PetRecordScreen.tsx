/**
 * PetRecordScreen — the pet owner's follow-up page, opened from a private link
 * the clinic sends (xpressvetmarketplace.com/pet/<token>). No login. Shows what
 * is due next, upcoming appointments, visits with medicines and instructions,
 * vaccines, lab results and surgeries, and how to reach the clinic.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch, getBackendUrl } from '../api/client';
import AddToHomeScreen, { useHomeScreenApp } from '../components/AddToHomeScreen';
import OwnerUpdateBox from '../components/OwnerUpdateBox';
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
  useHomeScreenApp(token ? `${getBackendUrl()}/api/v1/pet-record/${encodeURIComponent(token)}/manifest.webmanifest` : null, tr('Pet record'), '#0F766E');
  const [data, setData] = useState<Rec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [bDay, setBDay] = useState<string | null>(null);
  const [bTime, setBTime] = useState('any');
  const [bReason, setBReason] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bBusy, setBBusy] = useState(false);
  const [bMsg, setBMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const sendBooking = async () => {
    if (!bDay) { setBMsg({ ok: false, text: tr('Pick a day first.') }); return; }
    if (bReason.trim().length < 3) { setBMsg({ ok: false, text: tr('Please say what the visit is for.') }); return; }
    setBBusy(true); setBMsg(null);
    try {
      const res = await apiFetch(`/api/v1/pet-record/${encodeURIComponent(token)}/booking-request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferredDate: bDay, timeOfDay: bTime, reason: bReason.trim(), phone: bPhone.trim() || undefined }),
      });
      if (res.ok) { setBMsg({ ok: true, text: tr('Request sent. The clinic will confirm the time here.') }); setBReason(''); setBDay(null); setTries((n) => n + 1); }
      else setBMsg({ ok: false, text: res.body?.message || tr('Could not send your request. Please try again.') });
    } catch { setBMsg({ ok: false, text: tr('No internet connection. Please check it and try again.') }); }
    finally { setBBusy(false); }
  };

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

  const { pet, clinic, visits = [], vaccinations = [], dueSoon = [], labResults = [], surgeries = [], appointments = [], bills = [], balance = 0, bookingRequests = [], ownerUpdates = [] } = data;
  const money = (n: number) => `${clinic?.currencySymbol || '₦'}${Number(n || 0).toLocaleString(loc(), { maximumFractionDigits: 2 })}`;
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i + 1); return d; });
  const TIMES: [string, string][] = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['any', 'Any time']];
  const petLine = [pet.species, pet.breed, pet.sex && String(pet.sex).toLowerCase() !== 'unknown' ? tr(String(pet.sex).charAt(0).toUpperCase() + String(pet.sex).slice(1).toLowerCase()) : null, pet.dob ? ageText(pet.dob) : null, pet.weightKg ? `${pet.weightKg} kg` : null].filter(Boolean).join(' · ');

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <AddToHomeScreen storageKey={`pet:${token}`} color="#0F766E" title={tr('Keep {name} on your phone', { name: pet?.name || tr('your pet') })} text={tr('Add this page to your home screen to open vaccines, bills and bookings in one tap, like an app.')} />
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

      {/* Bills and how to pay */}
      {(balance > 0 || clinic?.paymentDetails) && (
        <Section title={tr('Bills & payment')} icon="card-outline">
          {balance > 0 ? (
            <>
              <Text style={styles.owed}>{tr('Amount owed')}: {money(balance)}</Text>
              {bills.map((b: any, i: number) => (
                <Line key={i} title={`${fmt(b.date)} · ${money(b.total)}`} sub={`${tr('Paid')} ${money(b.paid)} · ${tr('Balance')} ${money(b.balance)}`} warn />
              ))}
            </>
          ) : <Text style={styles.muted}>{tr('Nothing owed. Thank you.')}</Text>}
          {clinic?.paymentDetails ? (
            <View style={styles.note}><Text style={styles.label}>{tr('How to pay')}</Text><Text style={styles.entryText} selectable>{clinic.paymentDetails}</Text></View>
          ) : null}
          {balance > 0 ? <Text style={styles.muted}>{tr('After paying, send the clinic your receipt so they can update your bill.')}</Text> : null}
        </Section>
      )}

      {/* Ask for an appointment */}
      <Section title={tr('Ask for an appointment')} icon="calendar-number-outline">
        {bookingRequests.map((r: any, i: number) => (
          <Line key={`r${i}`}
            title={r.status === 'accepted' ? `${tr('Confirmed')}: ${fmtTime(r.confirmedStart)}` : r.status === 'declined' ? tr('The clinic could not fit this request') : `${tr('Waiting for the clinic')} · ${fmt(r.preferredDate)}, ${tr(TIMES.find((t) => t[0] === r.timeOfDay)?.[1] || 'Any time')}`}
            sub={[r.reason, r.reply].filter(Boolean).join(' — ')} warn={r.status === 'declined'} />
        ))}
        <Text style={[styles.label, { marginTop: 8 }]}>{tr('Day')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
          {days.map((d) => {
            const v = d.toISOString(); const on = bDay === v;
            return (
              <Pressable key={v} onPress={() => setBDay(v)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{d.toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={[styles.label, { marginTop: 10 }]}>{tr('Time of day')}</Text>
        <View style={styles.chipRow}>
          {TIMES.map(([k, l]) => (
            <Pressable key={k} onPress={() => setBTime(k)} style={[styles.chip, bTime === k && styles.chipOn]}>
              <Text style={[styles.chipText, bTime === k && styles.chipTextOn]}>{tr(l)}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput style={styles.input} placeholder={tr('What is the visit for? (e.g. vaccine, check-up, not eating)')} placeholderTextColor="#A1A1AA" value={bReason} onChangeText={setBReason} maxLength={300} multiline />
        <TextInput style={styles.input} placeholder={tr('Your phone number (optional)')} placeholderTextColor="#A1A1AA" value={bPhone} onChangeText={setBPhone} keyboardType="phone-pad" maxLength={30} />
        {bMsg ? <Text style={[styles.entryText, { color: bMsg.ok ? ACCENT : '#B91C1C' }]}>{bMsg.text}</Text> : null}
        <View style={styles.row}>
          <Pressable style={[styles.btn, bBusy && { opacity: 0.6 }]} onPress={sendBooking} disabled={bBusy}>
            {bBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{tr('Send request')}</Text>}
          </Pressable>
        </View>
      </Section>

      <OwnerUpdateBox token={token} petName={pet?.name || tr('your pet')} updates={ownerUpdates} fmt={fmtTime} onSent={() => setTries((n) => n + 1)} />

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
  owed: { fontSize: 18, fontWeight: '700', color: '#B91C1C', marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, marginRight: 6, backgroundColor: '#fff' },
  chipOn: { borderColor: ACCENT, backgroundColor: '#F0FDFA' },
  chipText: { fontSize: 13, color: '#3F3F46' },
  chipTextOn: { color: ACCENT, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 10, fontSize: 14, color: '#18181B', backgroundColor: '#fff' },
  langBox: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#E4E4E7', paddingHorizontal: 12, marginTop: 4 },
  footer: { textAlign: 'center', color: '#A1A1AA', fontSize: 12, marginTop: 12 },
});
