/**
 * VisitRecordScreen.tsx — record (or edit) one consultation the way a vet
 * writes a case: S (complaint + history) → O (vitals + system exam) →
 * A (differentials + diagnosis) → P (treatment, prescriptions with automatic
 * dose calculation, plan, owner instructions, follow-up). Photos/X-rays/lab
 * files can be attached. Saved to /api/v1/practice/patients/:id/treatments.
 * The server recalculates every dose (lib/clinicalRecord.js), so the printed
 * prescription always matches what was entered.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Switch } from 'react-native';
import { useTr } from '../i18n/tr';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Linking } from 'react-native';
import Dropdown from '../components/Dropdown';
import { businessFetch, uploadFile } from '../api/client';
import { showAlert } from '../utils/alert';
import {
  ATTITUDE, BODY_SYSTEMS, COMMON_MEDICATIONS, DEFAULT_SYSTEMS, FORMULATIONS, FREQUENCIES, HYDRATION, LYMPH_NODES,
  MEDICATION_ROUTES, MUCOUS_MEMBRANES, NORMAL_VITALS, PULSE_QUALITY, SPECIES_ALIASES, STRENGTH_UNITS, COMPLAINT_TEMPLATES,
} from '../constants/clinicalOptions';
import { FOOD_ANIMALS, doseCheck, prescriptionWarnings, vitalFlag } from '../utils/clinicalSafety';
import type { PatientLite, Visit } from '../utils/casePrint';
import { isNetworkFailure, newClientRef, queueVisit } from '../utils/visitQueue';

const TEAL = '#0D9488';
const VISIT_TYPES = ['Sick visit / Consultation', 'Recheck / Follow-up', 'Vaccination / Preventive', 'Emergency', 'Surgery',
  'House call', 'Farm visit', 'Teleconsult', 'Health certificate', 'Other'];
// Starting points per visit type — filled in only where the vet hasn't typed
// anything yet, so switching type never wipes work.
const VISIT_TEMPLATES: Record<string, { history?: string; plan?: string; ownerInstructions?: string; systems?: string[] }> = {
  'Sick visit / Consultation': {
    history: 'Duration: \nAppetite / water intake: \nVomiting / diarrhoea: \nVaccination & deworming status: \nDiet: \nPrevious treatment: ',
  },
  'Recheck / Follow-up': {
    history: 'Response to treatment since last visit: \nMedication given as prescribed (yes/no): \nNew problems: ',
    plan: 'Continue / adjust treatment: ',
  },
  'Vaccination / Preventive': {
    history: 'Previous vaccines: \nLast deworming: \nAny illness in the last 2 weeks: ',
    plan: 'Vaccine(s) given: \nNext vaccine due: \nNext deworming due: ',
    ownerInstructions: 'Mild tiredness or soreness for 1–2 days is normal. Call us if there is swelling of the face, vomiting, difficulty breathing or collapse.',
    systems: ['General appearance', 'Skin & coat', 'Eyes', 'Ears', 'Mouth & teeth', 'Cardiovascular', 'Respiratory', 'Lymph nodes'],
  },
  Emergency: {
    history: 'What happened and when: \nToxins / trauma / foreign body possible: \nFirst aid given: ',
    plan: 'Stabilisation: \nDiagnostics: \nAdmit / refer: ',
    systems: ['General appearance', 'Cardiovascular', 'Respiratory', 'Neurological', 'Abdomen / GIT'],
  },
  Surgery: {
    history: 'Procedure planned: \nFasted since: \nPre-op bloods: \nConsent signed: ',
    plan: 'Anaesthesia: \nProcedure: \nPost-op analgesia & antibiotics: \nSuture removal date: ',
    ownerInstructions: 'Keep the wound clean and dry. Use the cone/collar until the stitches are out. Give medicines as written. Call us if there is bleeding, swelling, discharge, or the animal stops eating.',
  },
  'Farm visit': {
    history: 'Number of animals / birds: \nNumber sick: \nNumber dead: \nAge / production stage: \nFeed & water source: \nVaccination history: \nRecent additions to the farm: ',
    plan: 'Treatment for the group: \nSamples taken: \nBiosecurity advice: ',
    systems: ['General appearance', 'Respiratory', 'Abdomen / GIT', 'Feathers / Comb / Wattle', 'Musculoskeletal', 'Feet / Hooves'],
  },
  'House call': { history: 'Address / landmark: \nDistance (km): \n' },
};

const AMOUNT_UNIT: Record<string, string> = { 'mg/ml': 'ml', 'mg/tab': 'tab', 'mg/cap': 'cap', 'mg/g': 'g', 'mg/sachet': 'sachet' };

type Finding = 'normal' | 'abnormal' | 'not_examined';
interface ExamRow { system: string; finding: Finding; notes: string }
interface RxForm {
  drug: string; formulation: string; strength: string; strengthUnit: string; doseMgPerKg: string; route: string;
  frequency: string; durationDays: string; quantity: string; instructions: string;
  withdrawalMeatDays: string; withdrawalMilkDays: string; withdrawalEggDays: string;
}
const emptyRx = (): RxForm => ({
  drug: '', formulation: '', strength: '', strengthUnit: 'mg/tab', doseMgPerKg: '', route: '', frequency: '', durationDays: '',
  quantity: '', instructions: '', withdrawalMeatDays: '', withdrawalMilkDays: '', withdrawalEggDays: '',
});

const n = (v: string) => { const x = parseFloat(String(v).replace(',', '.')); return Number.isFinite(x) ? x : undefined; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const s = (v: any) => (v === undefined || v === null ? '' : String(v));
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

export function calcDose(rx: Pick<RxForm, 'doseMgPerKg' | 'strength' | 'strengthUnit'>, weightKg?: number) {
  const d = n(rx.doseMgPerKg); const st = n(rx.strength);
  if (d === undefined || !weightKg) return null;
  const mg = r2(d * weightKg);
  const amount = st && AMOUNT_UNIT[rx.strengthUnit] ? r2(mg / st) : undefined;
  return { mg, amount, unit: AMOUNT_UNIT[rx.strengthUnit] };
}

interface Props { route: any; navigation: any }

export default function VisitRecordScreen({ route, navigation }: Props) {
  const patient: PatientLite = route.params.patient;
  const visit: Visit | undefined = route.params.visit;
  const species = patient.species ? SPECIES_ALIASES[patient.species] || patient.species : '';
  const ref = NORMAL_VITALS[species];
  const isFood = FOOD_ANIMALS.includes(species);

  const v0 = visit?.vitals || {};
  const [visitType, setVisitType] = useState(visit?.visitType || 'Sick visit / Consultation');
  const [date, setDate] = useState(visit?.date ? visit.date.slice(0, 10) : today());
  const [weight, setWeight] = useState(s(visit?.weightKg ?? (visit ? '' : patient.weightKg)));
  const [reason, setReason] = useState(visit?.reason || '');
  const [history, setHistory] = useState(visit ? visit.history || '' : VISIT_TEMPLATES['Sick visit / Consultation'].history || '');

  const [temp, setTemp] = useState(s(v0.temperatureC)); const [hr, setHr] = useState(s(v0.heartRate));
  const [rr, setRr] = useState(s(v0.respiratoryRate)); const [crt, setCrt] = useState(s(v0.crtSec));
  const [mm, setMm] = useState(s(v0.mucousMembranes)); const [hyd, setHyd] = useState(s(v0.hydration));
  const [ln, setLn] = useState(s(v0.lymphNodes)); const [pulse, setPulse] = useState(s(v0.pulseQuality));
  const [att, setAtt] = useState(s(v0.attitude)); const [bcs, setBcs] = useState(s(v0.bodyConditionScore));
  const [bcsScale, setBcsScale] = useState<5 | 9>(v0.bcsScale === 5 ? 5 : 9); const [pain, setPain] = useState(s(v0.painScore));

  const [exams, setExams] = useState<ExamRow[]>(() => {
    const saved = visit?.systemExams || [];
    const names = Array.from(new Set([...DEFAULT_SYSTEMS, ...saved.map((e) => e.system)]));
    return names.map((system) => {
      const e = saved.find((x) => x.system === system);
      return { system, finding: (e?.finding as Finding) || 'not_examined', notes: e?.notes || '' };
    });
  });
  const [addSystem, setAddSystem] = useState('');

  // New visit: pre-fill from today's triage (weight + vitals taken before the
  // doctor by the front desk, a nurse or a vet technician). Only empty fields
  // are filled; the doctor can change anything.
  const [triage, setTriage] = useState<any>(null);
  useEffect(() => {
    if (visit) return;
    let alive = true;
    businessFetch(`/api/v1/practice/patients/${patient._id}/triage`, { method: 'GET' }).then((r) => {
      const t = r.ok ? r.body?.data : null;
      if (!alive || !t) return;
      setTriage(t);
      const fill = (set: (f: (x: string) => string) => void, v: any) => { if (v != null && v !== '') set((x) => (x ? x : String(v))); };
      fill(setWeight as any, t.weightKg); fill(setTemp as any, t.temperatureC); fill(setHr as any, t.heartRate); fill(setRr as any, t.respiratoryRate);
      fill(setCrt as any, t.crtSec); fill(setMm as any, t.mucousMembranes); fill(setAtt as any, t.attitude); fill(setPain as any, t.painScore);
      fill(setBcs as any, t.bodyConditionScore); if (t.bcsScale === 5 || t.bcsScale === 9) setBcsScale(t.bcsScale);
      if (t.weightKg != null) setWeight(String(t.weightKg)); // today's weight beats the weight on file
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient._id]);

  const [diffs, setDiffs] = useState<string[]>(visit?.differentials?.length ? visit.differentials : ['']);
  const [diagnosis, setDiagnosis] = useState(visit?.diagnosis || '');
  const [dxStatus, setDxStatus] = useState<'' | 'tentative' | 'confirmed'>((visit?.diagnosisStatus as any) || '');

  const [treatment, setTreatment] = useState(visit?.treatment || '');
  const [rxs, setRxs] = useState<RxForm[]>(() => (visit?.prescriptions?.length
    ? visit.prescriptions.map((p) => ({ ...emptyRx(), ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, s(v)])) } as RxForm))
    : []));
  const [plan, setPlan] = useState(visit?.plan || '');
  const [ownerInstr, setOwnerInstr] = useState(visit?.ownerInstructions || '');
  const [followUp, setFollowUp] = useState(visit?.followUpDate ? visit.followUpDate.slice(0, 10) : '');
  const [notes, setNotes] = useState(visit?.notes || (visit && !visit.prescriptions?.length && visit.medications ? `Medications: ${visit.medications}` : ''));
  const [attachments, setAttachments] = useState(visit?.attachments || []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  // One id per new visit: makes saving idempotent, online or offline.
  const [clientRef] = useState(() => (visit ? '' : newClientRef()));

  const tr = useTr();
  const [addToProblems, setAddToProblems] = useState(!visit);
  const problems: { _id: string; title: string; status: string; since?: string }[] = ((patient as any).problems || []).filter((p: any) => p.status !== 'resolved');
  const spCanon = SPECIES_ALIASES[patient.species || ''] || patient.species || '';
  const POULTRY = ['Chicken', 'Turkey', 'Duck', 'Goose', 'Guinea Fowl', 'Quail', 'Pigeon'];
  const group: 'small' | 'farm' | 'poultry' = POULTRY.includes(spCanon) ? 'poultry' : FOOD_ANIMALS.includes(spCanon) ? 'farm' : 'small';
  const complaints = COMPLAINT_TEMPLATES.filter((c) => !c.for || c.for === group);
  const pickComplaint = (label: string, questions: string[]) => {
    const l = tr(label);
    if (reason.toLowerCase().includes(l.toLowerCase())) return;
    setReason((r) => (r.trim() ? `${r.trim()}, ${l.toLowerCase()}` : l));
    const block = [`${l}:`, ...questions.map((q) => `- ${tr(q)}: `)].join(String.fromCharCode(10));
    setHistory((h) => (h.trim() ? `${h.trim()}${String.fromCharCode(10, 10)}${block}` : block));
  };

  const weightNum = n(weight) ?? patient.weightKg;
  const warnings = useMemo(() => prescriptionWarnings(rxs, patient.species, patient.breed, patient.allergies),
    [rxs, patient.species, patient.breed, patient.allergies]);

  const setExam = (i: number, patch: Partial<ExamRow>) => setExams((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setRx = (i: number, patch: Partial<RxForm>) => setRxs((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const chooseVisitType = (t: string) => {
    setVisitType(t);
    if (visit) return; // never rewrite a saved visit
    const tpl = VISIT_TEMPLATES[t];
    if (!tpl) return;
    if (tpl.history && !history.trim()) setHistory(tpl.history);
    if (tpl.plan && !plan.trim()) setPlan(tpl.plan);
    if (tpl.ownerInstructions && !ownerInstr.trim()) setOwnerInstr(tpl.ownerInstructions);
    if (tpl.systems && exams.every((e) => e.finding === 'not_examined' && !e.notes)) {
      setExams(tpl.systems.map((system) => ({ system, finding: 'not_examined' as Finding, notes: '' })));
    }
  };

  const extFor = (name?: string | null, mime?: string | null, uri?: string) => {
    const fromName = name?.includes('.') ? name.split('.').pop() : undefined;
    const fromMime: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/webp': 'webp',
      'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/3gpp': '3gp', 'video/webm': 'webm', 'application/pdf': 'pdf' };
    const fromUri = uri && !uri.startsWith('blob:') && !uri.startsWith('data:') ? uri.split('?')[0].split('.').pop() : undefined;
    return (fromName || (mime && fromMime[mime]) || fromUri || 'jpg').toLowerCase();
  };

  const uploadOne = async (uri: string, ext: string, size?: number | null) => {
    const isVideo = ['mp4', 'mov', 'm4v', '3gp', 'webm'].includes(ext);
    const limit = (isVideo ? 25 : 10) * 1024 * 1024;
    if (size && size > limit) { showAlert('File too large', isVideo ? 'Videos can be up to 25 MB — record a shorter clip.' : 'Photos and documents can be up to 10 MB.'); return; }
    setUploading(true);
    try {
      const up = await uploadFile('/api/upload/clinical-file', uri, `visit-file.${ext}`, undefined, 'file');
      if (up.ok && up.body?.url) setAttachments((a) => [...a, { url: up.body.url, label: '', kind: up.body.kind || 'image' }]);
      else showAlert('Upload failed', up.userMessage || 'Could not upload the file.');
    } finally { setUploading(false); }
  };

  const pickMedia = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') { showAlert('Permission needed', 'Allow photo access to attach a picture or video.'); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 60 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    await uploadOne(a.uri, extFor(a.fileName, a.mimeType, a.uri), a.fileSize);
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') { showAlert('Permission needed', 'Allow camera access to take a photo.'); return; }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    await uploadOne(a.uri, extFor(a.fileName, a.mimeType, a.uri), a.fileSize);
  };

  const pickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    await uploadOne(a.uri, extFor(a.name, a.mimeType, a.uri), a.size);
  };

  const save = async () => {
    if (!reason.trim() && !diagnosis.trim()) { showAlert('Add a complaint', 'Enter at least the presenting complaint or a diagnosis.'); return; }
    setSaving(true);
    const body = {
      visitType, date, weightKg: weight ? n(weight) : undefined, reason, history,
      vitals: { temperatureC: temp, heartRate: hr, respiratoryRate: rr, crtSec: crt, mucousMembranes: mm, hydration: hyd,
        lymphNodes: ln, pulseQuality: pulse, attitude: att, bodyConditionScore: bcs, bcsScale, painScore: pain },
      systemExams: exams.filter((e) => e.finding !== 'not_examined' || e.notes.trim()),
      differentials: diffs.filter((d) => d.trim()),
      diagnosis, diagnosisStatus: dxStatus || undefined, treatment,
      prescriptions: rxs.filter((r) => r.drug.trim()),
      medications: '', // rebuilt from prescriptions on the server
      plan, ownerInstructions: ownerInstr, followUpDate: followUp || null, notes, attachments,
    };
    try {
      const res = visit
        ? await businessFetch(`/api/v1/practice/treatments/${visit._id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        : await businessFetch(`/api/v1/practice/patients/${patient._id}/treatments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, clientRef }) });
      if (res.ok && res.body?.success) {
        // Diagnosis → problem list (skipped if the same problem is already open).
        if (addToProblems && diagnosis.trim()) {
          await businessFetch(`/api/v1/practice/patients/${patient._id}/problems`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: diagnosis.trim(), since: date }),
          }).catch(() => null);
        }
        navigation.goBack();
      }
      else if (!visit && isNetworkFailure(res)) {
        // No internet (farm / house call): keep it on the phone and upload later.
        await queueVisit({ clientRef, patientId: patient._id, patientName: patient.name, body });
        showAlert('Saved on this phone', 'No internet right now. This visit is stored on the phone and will upload automatically when you open Practice Records with a connection.');
        navigation.goBack();
      }
      else showAlert('Could not save', res.body?.message || 'Please try again.');
    } catch {
      showAlert('No connection', 'Please check your connection and try again. Your entries are still on this screen.');
    } finally { setSaving(false); }
  };

  const flagStyle = (key: 'temp' | 'hr' | 'rr', val: string) => {
    const f = vitalFlag(patient.species, key, val);
    return f ? { borderColor: '#DC2626', backgroundColor: '#FEF2F2' } : null;
  };
  const flagText = (key: 'temp' | 'hr' | 'rr', val: string) => {
    const f = vitalFlag(patient.species, key, val);
    return f ? <Text style={styles.flag}>{f === 'high' ? '▲ above' : '▼ below'} typical</Text> : null;
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{patient.name}</Text>
      <Text style={styles.sub}>{[patient.species, patient.breed].filter(Boolean).join(' · ')}{weightNum ? ` · ${weightNum} kg` : ''}</Text>
      {patient.allergies ? <Text style={styles.alert}>Allergies / alerts: {patient.allergies}</Text> : null}
      {problems.length ? (
        <View style={styles.problems}>
          <Text style={styles.problemsTitle}>{tr('Problem list')}</Text>
          {problems.map((p) => (
            <Text key={p._id} style={styles.problemLine}>{p.title}{p.status === 'chronic' ? ` · ${tr('Chronic')}` : ''}{p.since ? ` · ${tr('since {date}', { date: new Date(p.since).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) })}` : ''}</Text>
          ))}
        </View>
      ) : null}

      <Dropdown label="Visit type" value={visitType} onChange={chooseVisitType} options={VISIT_TYPES} />
      <View style={styles.row2}>
        <View style={{ flex: 1 }}><Text style={styles.label}>Date</Text><TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" /></View>
        <View style={{ flex: 1 }}><Text style={styles.label}>Weight today (kg)</Text><TextInput style={styles.input} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="e.g. 24" /></View>
      </View>

      {/* ── S ── */}
      <Text style={styles.section}>S · Complaint & history</Text>
      <TextInput style={styles.input} placeholder="Presenting complaint (e.g. shaking head, smelly left ear)" value={reason} onChangeText={setReason} />
      {!visit ? (
        <>
          <Text style={styles.hint}>{tr('Tap a complaint to add it and the questions to ask:')}</Text>
          <View style={styles.chips}>
            {complaints.map((c) => {
              const on = reason.toLowerCase().includes(tr(c.label).toLowerCase());
              return (
                <TouchableOpacity key={c.label} style={[styles.chipSm, on && styles.chipOn]} onPress={() => pickComplaint(c.label, c.questions)}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{tr(c.label)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      ) : null}
      <TextInput style={[styles.input, styles.multi]} multiline placeholder="History: how long, diet, vaccination/deworming status, previous treatment, other pets…" value={history} onChangeText={setHistory} />

      {/* ── O: vitals ── */}
      <Text style={styles.section}>O · Vital signs</Text>
      {triage ? <Text style={styles.triageNote}>{tr('Taken before the consult by {name} at {time}. Check and correct if needed.', { name: triage.byName || '—', time: triage.at ? new Date(triage.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '' })}{triage.notes ? `\n${tr('Note')}: ${triage.notes}` : ''}</Text> : null}
      {ref ? <Text style={styles.hint}>Typical adult {species}: temp {ref.temp} · HR {ref.hr} · RR {ref.rr}</Text> : null}
      <View style={styles.row3}>
        <View style={{ flex: 1 }}><Text style={styles.label}>Temp °C</Text><TextInput style={[styles.input, flagStyle('temp', temp)]} value={temp} onChangeText={setTemp} keyboardType="decimal-pad" />{flagText('temp', temp)}</View>
        <View style={{ flex: 1 }}><Text style={styles.label}>Heart /min</Text><TextInput style={[styles.input, flagStyle('hr', hr)]} value={hr} onChangeText={setHr} keyboardType="number-pad" />{flagText('hr', hr)}</View>
        <View style={{ flex: 1 }}><Text style={styles.label}>Resp /min</Text><TextInput style={[styles.input, flagStyle('rr', rr)]} value={rr} onChangeText={setRr} keyboardType="number-pad" />{flagText('rr', rr)}</View>
      </View>
      <View style={styles.row2}>
        <View style={{ flex: 1 }}><Text style={styles.label}>CRT (sec)</Text><TextInput style={styles.input} value={crt} onChangeText={setCrt} keyboardType="decimal-pad" placeholder="< 2" /></View>
        <View style={{ flex: 1 }}><Text style={styles.label}>Pain 0–10</Text><TextInput style={styles.input} value={pain} onChangeText={setPain} keyboardType="number-pad" /></View>
      </View>
      <Dropdown label="Mucous membranes" value={mm} onChange={setMm} options={MUCOUS_MEMBRANES} />
      <Dropdown label="Hydration" value={hyd} onChange={setHyd} options={HYDRATION} />
      <Dropdown label="Attitude / demeanour" value={att} onChange={setAtt} options={ATTITUDE} />
      <Dropdown label="Lymph nodes" value={ln} onChange={setLn} options={LYMPH_NODES} />
      <Dropdown label="Pulse" value={pulse} onChange={setPulse} options={PULSE_QUALITY} />
      <Text style={styles.label}>Body condition score (1–{bcsScale}) · <Text style={styles.link} onPress={() => { setBcsScale(bcsScale === 9 ? 5 : 9); setBcs(''); }}>use 1–{bcsScale === 9 ? 5 : 9} scale</Text></Text>
      <View style={styles.chips}>
        {Array.from({ length: bcsScale }, (_, i) => String(i + 1)).map((x) => (
          <TouchableOpacity key={x} style={[styles.chip, bcs === x && styles.chipOn]} onPress={() => setBcs(bcs === x ? '' : x)}>
            <Text style={[styles.chipText, bcs === x && styles.chipTextOn]}>{x}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── O: system exam ── */}
      <Text style={styles.section}>O · Physical exam by system</Text>
      <Text style={styles.hint}>Tap Normal or Abnormal. Leave “—” for systems you didn’t examine.</Text>
      {exams.map((e, i) => (
        <View key={e.system} style={styles.examRow}>
          <View style={styles.rowBetween}>
            <Text style={styles.examName}>{e.system}</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['normal', 'abnormal', 'not_examined'] as Finding[]).map((f) => (
                <TouchableOpacity key={f} onPress={() => setExam(i, { finding: f })}
                  style={[styles.mini, e.finding === f && (f === 'abnormal' ? styles.miniBad : f === 'normal' ? styles.miniOk : styles.miniNe)]}>
                  <Text style={[styles.miniText, e.finding === f && f !== 'not_examined' && { color: '#fff' }]}>{f === 'normal' ? 'Normal' : f === 'abnormal' ? 'Abnormal' : '—'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          {e.finding === 'abnormal' || e.notes ? (
            <TextInput style={[styles.input, { marginTop: 6, marginBottom: 0 }]} multiline value={e.notes} onChangeText={(t) => setExam(i, { notes: t })}
              placeholder={e.system === 'Ears' ? 'e.g. L ear: brown waxy discharge, erythema, painful; R ear normal' : 'Describe the finding'} />
          ) : null}
        </View>
      ))}
      <Dropdown label="+ Add another system" value={addSystem} allowFreeText={false}
        options={BODY_SYSTEMS.filter((b) => !exams.some((e) => e.system === b))}
        onChange={(v) => { if (v) setExams((xs) => [...xs, { system: v, finding: 'abnormal', notes: '' }]); setAddSystem(''); }} />

      {/* ── A ── */}
      <Text style={styles.section}>A · Assessment</Text>
      <Text style={styles.label}>Differential diagnoses</Text>
      {diffs.map((d, i) => (
        <View key={i} style={styles.rowBetween}>
          <TextInput style={[styles.input, { flex: 1 }]} value={d} placeholder={`Differential ${i + 1}`} onChangeText={(t) => setDiffs((xs) => xs.map((x, j) => (j === i ? t : x)))} />
          {diffs.length > 1 ? <TouchableOpacity onPress={() => setDiffs((xs) => xs.filter((_, j) => j !== i))}><Text style={styles.remove}>✕</Text></TouchableOpacity> : null}
        </View>
      ))}
      <TouchableOpacity onPress={() => setDiffs((xs) => [...xs, ''])}><Text style={styles.link}>+ Add differential</Text></TouchableOpacity>
      <Text style={[styles.label, { marginTop: 12 }]}>Diagnosis</Text>
      <TextInput style={styles.input} value={diagnosis} onChangeText={setDiagnosis} placeholder="e.g. Otitis externa (left), suspected Malassezia" />
      <View style={styles.chips}>
        {(['tentative', 'confirmed'] as const).map((x) => (
          <TouchableOpacity key={x} style={[styles.chip, dxStatus === x && styles.chipOn]} onPress={() => setDxStatus(dxStatus === x ? '' : x)}>
            <Text style={[styles.chipText, dxStatus === x && styles.chipTextOn]}>{x === 'tentative' ? 'Tentative' : 'Confirmed'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {diagnosis.trim() ? (
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{tr('Add this diagnosis to the problem list')}</Text>
          <Switch value={addToProblems} onValueChange={setAddToProblems} trackColor={{ true: TEAL }} />
        </View>
      ) : null}

      {/* ── P ── */}
      <Text style={styles.section}>P · Treatment & prescription</Text>
      <TextInput style={[styles.input, styles.multi]} multiline placeholder="Treatment given in clinic (e.g. ear flush, injections given today)" value={treatment} onChangeText={setTreatment} />

      {rxs.map((rx, i) => {
        const c = calcDose(rx, weightNum);
        return (
          <View key={i} style={styles.rxCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.rxTitle}>℞ {i + 1}</Text>
              <TouchableOpacity onPress={() => setRxs((xs) => xs.filter((_, j) => j !== i))}><Text style={styles.remove}>Remove</Text></TouchableOpacity>
            </View>
            <Dropdown label="Drug" value={rx.drug} onChange={(v) => setRx(i, { drug: v })} options={COMMON_MEDICATIONS} placeholder="Pick or type a drug" />
            <Dropdown label="Form" value={rx.formulation} onChange={(v) => setRx(i, { formulation: v })} options={FORMULATIONS} />
            <Text style={styles.label}>Strength</Text>
            <View style={styles.row2}>
              <TextInput style={[styles.input, { flex: 1 }]} value={rx.strength} onChangeText={(t) => setRx(i, { strength: t })} keyboardType="decimal-pad" placeholder="e.g. 250" />
              <View style={[styles.chips, { flex: 2 }]}>
                {STRENGTH_UNITS.map((u) => (
                  <TouchableOpacity key={u} style={[styles.chipSm, rx.strengthUnit === u && styles.chipOn]} onPress={() => setRx(i, { strengthUnit: u })}>
                    <Text style={[styles.chipText, rx.strengthUnit === u && styles.chipTextOn]}>{u}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <Text style={styles.label}>Dose (mg/kg) — you enter it, the app does the maths</Text>
            <TextInput style={styles.input} value={rx.doseMgPerKg} onChangeText={(t) => setRx(i, { doseMgPerKg: t })} keyboardType="decimal-pad" placeholder="e.g. 12.5" />
            {c ? (
              <Text style={styles.calc}>= {c.mg} mg per dose{c.amount !== undefined ? ` → give ${c.amount} ${c.unit}` : ''}  (at {weightNum} kg)</Text>
            ) : rx.doseMgPerKg ? <Text style={styles.hint}>Enter today’s weight above to calculate the amount.</Text> : null}
            {(() => {
              const dc = doseCheck(rx.drug, patient.species, rx.doseMgPerKg);
              if (!dc) return null;
              return (
                <Text style={[styles.hint, dc.flag && styles.doseWarn]}>
                  {dc.flag ? `${dc.flag === 'high' ? tr('Above') : tr('Below')} ${tr('the usual dose')}. ` : ''}{tr('Usual dose for {species}: {range}', { species: tr(spCanon), range: dc.range })}{dc.note ? `. ${tr(dc.note)}` : ''}
                </Text>
              );
            })()}
            <Dropdown label="Route" value={rx.route} onChange={(v) => setRx(i, { route: v })} options={MEDICATION_ROUTES} />
            <Dropdown label="How often" value={rx.frequency} onChange={(v) => setRx(i, { frequency: v })} options={FREQUENCIES} />
            <View style={styles.row2}>
              <View style={{ flex: 1 }}><Text style={styles.label}>Days</Text><TextInput style={styles.input} value={rx.durationDays} onChangeText={(t) => setRx(i, { durationDays: t })} keyboardType="number-pad" /></View>
              <View style={{ flex: 1 }}><Text style={styles.label}>Qty dispensed</Text><TextInput style={styles.input} value={rx.quantity} onChangeText={(t) => setRx(i, { quantity: t })} placeholder="e.g. 14 tabs" /></View>
            </View>
            <TextInput style={styles.input} value={rx.instructions} onChangeText={(t) => setRx(i, { instructions: t })} placeholder="Instructions for owner (e.g. give with food)" />
            {isFood ? (
              <>
                <Text style={styles.label}>Withdrawal period from label (days)</Text>
                <View style={styles.row3}>
                  <TextInput style={[styles.input, { flex: 1 }]} value={rx.withdrawalMeatDays} onChangeText={(t) => setRx(i, { withdrawalMeatDays: t })} keyboardType="number-pad" placeholder="Meat" />
                  <TextInput style={[styles.input, { flex: 1 }]} value={rx.withdrawalMilkDays} onChangeText={(t) => setRx(i, { withdrawalMilkDays: t })} keyboardType="number-pad" placeholder="Milk" />
                  <TextInput style={[styles.input, { flex: 1 }]} value={rx.withdrawalEggDays} onChangeText={(t) => setRx(i, { withdrawalEggDays: t })} keyboardType="number-pad" placeholder="Eggs" />
                </View>
              </>
            ) : null}
          </View>
        );
      })}
      <TouchableOpacity style={styles.addRx} onPress={() => setRxs((xs) => [...xs, emptyRx()])}><Text style={styles.addRxText}>+ Add drug</Text></TouchableOpacity>
      {warnings.length ? (
        <View style={styles.warnBox}>
          {warnings.map((w, i) => <Text key={i} style={styles.warnText}>⚠️ {w}</Text>)}
          <Text style={styles.warnFoot}>Reminders only — your clinical judgement decides.</Text>
        </View>
      ) : null}

      <TextInput style={[styles.input, styles.multi]} multiline placeholder="Plan (tests to run, next steps)" value={plan} onChangeText={setPlan} />
      <TextInput style={[styles.input, styles.multi]} multiline placeholder="Instructions for the owner (printed + WhatsApp)" value={ownerInstr} onChangeText={setOwnerInstr} />

      <Text style={styles.label}>Follow-up / recheck</Text>
      <View style={styles.chips}>
        {[['3 days', 3], ['1 week', 7], ['10 days', 10], ['2 weeks', 14], ['1 month', 30]].map(([l, d]) => (
          <TouchableOpacity key={l as string} style={[styles.chipSm, followUp === addDays(d as number) && styles.chipOn]} onPress={() => setFollowUp(addDays(d as number))}>
            <Text style={[styles.chipText, followUp === addDays(d as number) && styles.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput style={styles.input} value={followUp} onChangeText={setFollowUp} placeholder="YYYY-MM-DD (you get a reminder 3 days before)" />

      <TextInput style={[styles.input, styles.multi]} multiline placeholder="Other notes" value={notes} onChangeText={setNotes} />

      <Text style={styles.label}>Photos, videos, X-rays, lab reports</Text>
      {attachments.map((a, i) => (
        <View key={a.url} style={styles.rowBetween}>
          <Text style={styles.link} onPress={() => Linking.openURL(a.url)}>{a.kind === 'video' ? '🎬' : a.kind === 'document' ? '📄' : '🖼️'}</Text>
          <TextInput style={[styles.input, { flex: 1 }]} value={a.label || ''} placeholder={`File ${i + 1} label (e.g. Left ear)`}
            onChangeText={(t) => setAttachments((xs) => xs.map((x, j) => (j === i ? { ...x, label: t } : x)))} />
          <TouchableOpacity onPress={() => setAttachments((xs) => xs.filter((_, j) => j !== i))}><Text style={styles.remove}>✕</Text></TouchableOpacity>
        </View>
      ))}
      {uploading ? <ActivityIndicator color={TEAL} style={{ marginBottom: 12 }} /> : (
        <View style={styles.row3}>
          {Platform.OS !== 'web' ? (
            <TouchableOpacity style={[styles.addRx, { flex: 1 }]} onPress={takePhoto}><Text style={styles.addRxText}>📷 Camera</Text></TouchableOpacity>
          ) : null}
          <TouchableOpacity style={[styles.addRx, { flex: 1 }]} onPress={pickMedia}><Text style={styles.addRxText}>🖼️ Photo / video</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.addRx, { flex: 1 }]} onPress={pickDocument}><Text style={styles.addRxText}>📄 PDF / doc</Text></TouchableOpacity>
        </View>
      )}

      <TouchableOpacity style={styles.save} onPress={save} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{visit ? 'Save changes' : 'Save visit'}</Text>}
      </TouchableOpacity>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  triageNote: { backgroundColor: '#ECFDF5', color: '#065F46', borderRadius: 8, padding: 8, fontSize: 12, marginBottom: 8 },
  problems: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 8, padding: 10, marginTop: 8 },
  problemsTitle: { fontSize: 12, fontWeight: '700', color: '#92400E', marginBottom: 2 },
  problemLine: { fontSize: 13, color: '#78350F', marginTop: 2 },
  doseWarn: { color: '#B91C1C', fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  switchLabel: { fontSize: 13, color: '#374151', flex: 1 },
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  title: { fontSize: 20, fontWeight: '800', color: '#111827' },
  sub: { fontSize: 13, color: '#6B7280', marginBottom: 10 },
  alert: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderWidth: 1, color: '#991B1B', padding: 8, borderRadius: 8, marginBottom: 10, fontWeight: '700' },
  section: { fontSize: 15, fontWeight: '900', color: TEAL, marginTop: 18, marginBottom: 8, borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: '#6B7280', marginBottom: 6 },
  hint: { fontSize: 12, color: '#6B7280', marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 11, fontSize: 15, marginBottom: 10, backgroundColor: '#fff', minHeight: 44 },
  multi: { minHeight: 80, textAlignVertical: 'top' },
  row2: { flexDirection: 'row', gap: 10 },
  row3: { flexDirection: 'row', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  flag: { color: '#DC2626', fontSize: 11, fontWeight: '800', marginTop: -6, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 7, backgroundColor: '#fff' },
  chipSm: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: '#fff' },
  chipOn: { backgroundColor: TEAL, borderColor: TEAL },
  chipText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  chipTextOn: { color: '#fff' },
  examRow: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#EEF2F7', padding: 10, marginBottom: 8 },
  examName: { fontSize: 14, fontWeight: '700', color: '#111827', flexShrink: 1 },
  mini: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  miniOk: { backgroundColor: '#059669', borderColor: '#059669' },
  miniBad: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
  miniNe: { backgroundColor: '#F3F4F6' },
  miniText: { fontSize: 11, fontWeight: '800', color: '#374151' },
  link: { color: TEAL, fontWeight: '800', fontSize: 13 },
  remove: { color: '#B91C1C', fontWeight: '800', fontSize: 13, paddingHorizontal: 6, marginBottom: 10 },
  rxCard: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#CCFBF1', padding: 12, marginBottom: 10 },
  rxTitle: { fontSize: 16, fontWeight: '900', color: TEAL, marginBottom: 6 },
  calc: { backgroundColor: '#F0FDFA', color: '#065F46', fontWeight: '900', fontSize: 15, padding: 10, borderRadius: 8, marginBottom: 10 },
  addRx: { borderWidth: 1, borderColor: TEAL, borderStyle: 'dashed', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  addRxText: { color: TEAL, fontWeight: '800' },
  warnBox: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D', borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  warnText: { color: '#92400E', fontSize: 13, marginBottom: 4, fontWeight: '600' },
  warnFoot: { color: '#92400E', fontSize: 11, fontStyle: 'italic' },
  save: { backgroundColor: TEAL, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 10 },
  saveText: { color: '#fff', fontWeight: '900', fontSize: 16 },
});
