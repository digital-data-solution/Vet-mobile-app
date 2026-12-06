/**
 * PatientDetailScreen.tsx
 *
 * A single patient: profile, treatment history, and vaccination schedule.
 * GET /api/v1/practice/patients/:id returns the patient plus both timelines
 * in one call, so this screen re-fetches everything after any mutation.
 */

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { businessFetch, uploadFile } from '../api/client';
import { showAlert } from '../utils/alert';
import Dropdown from '../components/Dropdown';
import WeightChart from '../components/WeightChart';
import RecordPaymentModal from '../components/RecordPaymentModal';
import { money } from '../utils/money';
import {
  SPECIES, SEX, VACCINES, DEWORMERS, ECTOPARASITICIDES, PREVENTIVE_KINDS, GROUP_SPECIES, breedsFor, sexLabel, sexFromLabel,
} from '../constants/clinicalOptions';
import {
  ageText, caseSummaryHtml, prescriptionHtml, visitWhatsAppText, whatsAppLink, vitalsList, rxLine, type Clinic, type Visit,
} from '../utils/casePrint';
import { printHtml, sharePdf } from '../utils/print';

type Treatment = Visit;
interface Vaccination {
  _id: string; kind?: 'vaccination' | 'deworming' | 'ectoparasite'; vaccineName: string; dateGiven?: string;
  nextDueDate?: string; doseGiven?: string; batchNo?: string; notes?: string;
}
interface LabResult {
  _id: string; testName: string; sampleType?: string; results?: string; referenceRange?: string;
  status?: string; performedAt?: string; technicianName?: string; attachmentUrl?: string; notes?: string;
}
interface Patient {
  _id: string; name: string; species?: string; breed?: string; sex?: string; neutered?: boolean;
  dob?: string; weightKg?: number; color?: string; microchipId?: string; notes?: string;
  allergies?: string; isGroup?: boolean; groupCount?: number; diet?: string;
  client?: { _id?: string; name?: string; phone?: string; email?: string };
  treatments: Treatment[]; vaccinations: Vaccination[]; labResults?: LabResult[]; clinic?: Clinic | null;
}

// Stable, human-readable patient ID derived from the record id (no migration
// needed) — shown so staff reference the exact patient without confusion.
const patientCode = (id: string) => 'PT-' + String(id).slice(-6).toUpperCase();

const LAB_STATUSES = ['pending', 'normal', 'abnormal', 'inconclusive'] as const;
const statusColor: Record<string, string> = { normal: '#059669', abnormal: '#DC2626', inconclusive: '#D97706', pending: '#6B7280' };

interface Props { route: any; navigation: any; }

const TEAL = '#0D9488';
const fmt = (d?: string) => d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export default function PatientDetailScreen({ route, navigation }: Props) {
  const patientId: string = route?.params?.patientId;
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [used, setUsed] = useState<any[]>([]);
  const [paying, setPaying] = useState<any | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [eName, setEName] = useState(''); const [eSpecies, setESpecies] = useState('');
  const [eBreed, setEBreed] = useState(''); const [eDob, setEDob] = useState('');
  const [eWeight, setEWeight] = useState(''); const [eColor, setEColor] = useState('');
  const [eMicrochip, setEMicrochip] = useState(''); const [eNotes, setENotes] = useState('');
  const [eSex, setESex] = useState('Unknown'); const [eAllergies, setEAllergies] = useState('');
  const [eGroupCount, setEGroupCount] = useState(''); const [eDiet, setEDiet] = useState('');
  const [saving, setSaving] = useState(false);


  const [vxOpen, setVxOpen] = useState(false);
  const [vxName, setVxName] = useState(''); const [vxDate, setVxDate] = useState('');
  const [vxNextDue, setVxNextDue] = useState(''); const [vxNotes, setVxNotes] = useState('');
  const [vxKind, setVxKind] = useState<'vaccination' | 'deworming' | 'ectoparasite'>('vaccination'); const [vxDose, setVxDose] = useState('');
  const [vxBatch, setVxBatch] = useState('');
  const [savingVx, setSavingVx] = useState(false);

  const [lxOpen, setLxOpen] = useState(false);
  const [lxTest, setLxTest] = useState(''); const [lxSample, setLxSample] = useState('');
  const [lxResults, setLxResults] = useState(''); const [lxRef, setLxRef] = useState('');
  const [lxStatus, setLxStatus] = useState<typeof LAB_STATUSES[number]>('pending');
  const [lxTech, setLxTech] = useState(''); const [lxDate, setLxDate] = useState('');
  const [lxNotes, setLxNotes] = useState(''); const [lxAttachment, setLxAttachment] = useState('');
  const [lxUploading, setLxUploading] = useState(false); const [savingLx, setSavingLx] = useState(false);

  const fetchPatient = useCallback(async () => {
    setLoading(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}`, { method: 'GET' });
      if (res.ok && res.body?.data) setPatient(res.body.data);
      else showAlert('Error', res.body?.message || 'Could not load patient.');
      businessFetch(`/api/v1/practice/patients/${patientId}/invoices`, { method: 'GET' })
        .then((r) => { if (r.ok) setInvoices(r.body?.data || []); }).catch(() => {});
      businessFetch(`/api/v1/business/clinic-use?patientId=${patientId}`, { method: 'GET' })
        .then((r) => { if (r.ok) setUsed(r.body?.data || []); }).catch(() => {});
    } catch {
      showAlert('Error', 'Could not load patient. Pull to refresh.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useFocusEffect(useCallback(() => { fetchPatient(); }, [fetchPatient]));

  const openEdit = () => {
    if (!patient) return;
    setEName(patient.name); setESpecies(patient.species || ''); setEBreed(patient.breed || '');
    setEDob(patient.dob ? patient.dob.slice(0, 10) : ''); setEWeight(patient.weightKg?.toString() || '');
    setEColor(patient.color || ''); setEMicrochip(patient.microchipId || ''); setENotes(patient.notes || '');
    setESex(sexLabel(patient.sex, patient.neutered)); setEAllergies(patient.allergies || '');
    setEGroupCount(patient.groupCount?.toString() || ''); setEDiet(patient.diet || '');
    setEditOpen(true);
  };

  const submitEdit = async () => {
    if (!eName.trim()) { showAlert('Name required', 'Enter the patient\'s name.'); return; }
    setSaving(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: eName.trim(), species: eSpecies, breed: eBreed, dob: eDob || undefined, ...sexFromLabel(eSex),
          weightKg: eWeight ? parseFloat(eWeight) : undefined, color: eColor, microchipId: eMicrochip, notes: eNotes,
          allergies: eAllergies, diet: eDiet,
          isGroup: !!eGroupCount && parseInt(eGroupCount, 10) > 1, groupCount: eGroupCount ? parseInt(eGroupCount, 10) : undefined,
        }),
      });
      if (res.ok && res.body?.success) { setEditOpen(false); await fetchPatient(); }
      else showAlert('Error', res.body?.message || 'Could not update patient.');
    } catch {
      showAlert('Error', 'Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    showAlert(
      'Delete Patient?',
      `This removes ${patient?.name} and all their treatment/vaccination history. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ],
    );
  };

  const doDelete = async () => {
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}`, { method: 'DELETE' });
      if (res.ok && res.body?.success) navigation.goBack();
      else showAlert('Error', res.body?.message || 'Could not delete patient.');
    } catch {
      showAlert('Error', 'Please check your connection and try again.');
    }
  };

  const openVisit = (visit?: Treatment) => {
    if (!patient) return;
    const { treatments, vaccinations, labResults, clinic, ...lite } = patient;
    navigation.navigate('VisitRecord', { patient: lite, visit });
  };

  const billVisit = (visit?: Treatment) => {
    if (!patient) return;
    const { treatments, vaccinations, labResults, clinic, ...lite } = patient;
    navigation.navigate('Invoice', { patient: lite, visit });
  };

  const docName = (kind: string, v: Treatment) => `${kind}-${patient?.name || 'patient'}-${(v.date || '').slice(0, 10)}.pdf`.replace(/\s+/g, '-');
  const printVisit = (v: Treatment, kind: 'case' | 'rx', mode: 'print' | 'pdf') => {
    if (!patient) return;
    const html = kind === 'case' ? caseSummaryHtml(patient, v, patient.clinic) : prescriptionHtml(patient, v, patient.clinic);
    const text = visitWhatsAppText(patient, v, patient.clinic);
    if (mode === 'print') printHtml(html, text);
    else sharePdf(html, docName(kind === 'case' ? 'case-summary' : 'prescription', v), text);
  };
  const whatsAppVisit = (v: Treatment) => {
    if (!patient) return;
    Linking.openURL(whatsAppLink(patient.client?.phone, visitWhatsAppText(patient, v, patient.clinic)))
      .catch(() => showAlert('WhatsApp', 'Could not open WhatsApp on this device.'));
  };
  const deleteVisit = (id: string) => {
    showAlert('Delete visit?', 'Remove this visit record? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const res = await businessFetch(`/api/v1/practice/treatments/${id}`, { method: 'DELETE' });
        if (res.ok && res.body?.success) await fetchPatient();
        else showAlert('Error', res.body?.message || 'Could not delete.');
      } },
    ]);
  };

  const openAddVx = () => {
    setVxName(''); setVxDate(new Date().toISOString().slice(0, 10)); setVxNextDue(''); setVxNotes('');
    setVxKind('vaccination'); setVxDose(''); setVxBatch('');
    setVxOpen(true);
  };

  const submitVx = async () => {
    if (!vxName.trim()) { showAlert('Name required', 'Pick the vaccine or product that was given.'); return; }
    setSavingVx(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}/vaccinations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: vxKind, vaccineName: vxName.trim(), dateGiven: vxDate || undefined, nextDueDate: vxNextDue || undefined, doseGiven: vxDose, batchNo: vxBatch, notes: vxNotes }),
      });
      if (res.ok && res.body?.success) { setVxOpen(false); await fetchPatient(); }
      else showAlert('Error', res.body?.message || 'Could not save vaccination record.');
    } catch {
      showAlert('Error', 'Please check your connection and try again.');
    } finally {
      setSavingVx(false);
    }
  };

  const openAddLx = () => {
    setLxTest(''); setLxSample(''); setLxResults(''); setLxRef(''); setLxStatus('pending');
    setLxTech(''); setLxDate(''); setLxNotes(''); setLxAttachment('');
    setLxOpen(true);
  };

  const pickLxAttachment = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') { showAlert('Permission needed', 'Allow photo access to attach a result.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;
    setLxUploading(true);
    try {
      const uri = result.assets[0].uri;
      const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
      const up = await uploadFile('/api/upload/asset', uri, `lab-result.${ext}`, { folder: 'lab-results' }, 'image');
      if (up.ok && up.body?.url) setLxAttachment(up.body.url);
      else showAlert('Upload failed', up.userMessage || 'Could not upload the file.');
    } finally { setLxUploading(false); }
  };

  const submitLx = async () => {
    if (!lxTest.trim()) { showAlert('Test name required', 'Enter the test name (e.g. Complete Blood Count).'); return; }
    setSavingLx(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}/lab`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          testName: lxTest.trim(), sampleType: lxSample, results: lxResults, referenceRange: lxRef,
          status: lxStatus, technicianName: lxTech, performedAt: lxDate || undefined,
          notes: lxNotes, attachmentUrl: lxAttachment || undefined,
        }),
      });
      if (res.ok && res.body?.success) { setLxOpen(false); await fetchPatient(); }
      else showAlert('Error', res.body?.message || 'Could not save lab result.');
    } catch {
      showAlert('Error', 'Please check your connection and try again.');
    } finally { setSavingLx(false); }
  };

  const deleteLx = (id: string) => {
    showAlert('Delete result?', 'Remove this lab result?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const res = await businessFetch(`/api/v1/practice/lab/${id}`, { method: 'DELETE' });
        if (res.ok && res.body?.success) await fetchPatient();
        else showAlert('Error', res.body?.message || 'Could not delete.');
      } },
    ]);
  };

  if (loading || !patient) {
    return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  }

  return (
    <>
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.patientName}>{patient.name}</Text>
          <TouchableOpacity onPress={openEdit}><Text style={styles.editLink}>Edit</Text></TouchableOpacity>
        </View>
        <Text style={styles.patientId}>ID: {patientCode(patient._id)}</Text>
        {patient.client?.name ? <Text style={styles.infoLine}>👤 Owner: {patient.client.name}{patient.client.phone ? ` · ${patient.client.phone}` : ''}</Text> : null}
        {patient.allergies ? <Text style={styles.allergy}>⚠️ Allergies / alerts: {patient.allergies}</Text> : null}
        <Text style={styles.infoLine}>{[patient.species, patient.breed, patient.sex && patient.sex !== 'unknown' ? sexLabel(patient.sex, patient.neutered) : ''].filter(Boolean).join(' · ') || 'No details yet'}</Text>
        {patient.isGroup && patient.groupCount ? <Text style={styles.infoLine}>🐔 Flock / herd: {patient.groupCount}</Text> : null}
        {patient.dob ? <Text style={styles.infoLine}>🎂 Born {fmt(patient.dob)} ({ageText(patient.dob)})</Text> : null}
        {patient.weightKg ? <Text style={styles.infoLine}>⚖️ {patient.weightKg} kg</Text> : null}
        {patient.color ? <Text style={styles.infoLine}>🎨 {patient.color}</Text> : null}
        {patient.microchipId ? <Text style={styles.infoLine}>🔖 Microchip: {patient.microchipId}</Text> : null}
        {patient.diet ? <Text style={styles.infoLine}>🍽️ Diet: {patient.diet}</Text> : null}
        {patient.notes ? <Text style={styles.notes}>{patient.notes}</Text> : null}
        <TouchableOpacity onPress={confirmDelete}><Text style={styles.deleteLink}>Delete Patient</Text></TouchableOpacity>
      </View>

      <WeightChart points={patient.treatments.filter((t) => t.weightKg).map((t) => ({ date: t.date, weightKg: t.weightKg as number }))} />

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>💉 Vaccines · Deworming · Flea/Tick</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAddVx}><Text style={styles.addBtnText}>+ Add</Text></TouchableOpacity>
      </View>
      {patient.vaccinations.length === 0 ? (
        <Text style={styles.empty}>No vaccination records yet.</Text>
      ) : patient.vaccinations.map((v) => (
        <View key={v._id} style={styles.entryCard}>
          <Text style={styles.entryTitle}>{v.kind === 'deworming' ? '🪱 ' : v.kind === 'ectoparasite' ? '🐜 ' : '💉 '}{v.vaccineName}{v.doseGiven ? ` · ${v.doseGiven}` : ''}</Text>
          <Text style={styles.entryMeta}>Given {fmt(v.dateGiven)}{v.nextDueDate ? ` · Next due ${fmt(v.nextDueDate)}` : ''}{v.batchNo ? ` · Batch ${v.batchNo}` : ''}</Text>
          {v.notes ? <Text style={styles.entryNotes}>{v.notes}</Text> : null}
        </View>
      ))}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>📋 Visits & Treatment</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => openVisit()}><Text style={styles.addBtnText}>+ New visit</Text></TouchableOpacity>
      </View>
      {patient.treatments.length === 0 ? (
        <Text style={styles.empty}>No visits yet. Tap “+ New visit” to record a consultation.</Text>
      ) : patient.treatments.map((t) => {
        const vit = vitalsList(t.vitals);
        const abnormal = (t.systemExams || []).filter((e) => e.finding === 'abnormal');
        return (
          <View key={t._id} style={styles.entryCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.entryTitle, { flex: 1 }]}>{t.reason || t.visitType || 'Visit'} · {fmt(t.date)}</Text>
              <TouchableOpacity onPress={() => openVisit(t)}><Text style={styles.editLink}>Edit</Text></TouchableOpacity>
            </View>
            {t.weightKg ? <Text style={styles.entryMeta}>⚖️ {t.weightKg} kg</Text> : null}
            {vit.length ? <Text style={styles.entryMeta}>🩺 {vit.join(' · ')}</Text> : null}
            {abnormal.map((e) => <Text key={e.system} style={styles.entryMeta}>• {e.system}: {e.notes || 'abnormal'}</Text>)}
            {t.differentials?.length ? <Text style={styles.entryMeta}>DDx: {t.differentials.join(', ')}</Text> : null}
            {t.diagnosis ? <Text style={styles.entryMeta}>Diagnosis{t.diagnosisStatus ? ` (${t.diagnosisStatus})` : ''}: {t.diagnosis}</Text> : null}
            {t.treatment ? <Text style={styles.entryMeta}>Treatment: {t.treatment}</Text> : null}
            {t.prescriptions?.length
              ? t.prescriptions.map((r, i) => <Text key={i} style={styles.entryMeta}>℞ {rxLine(r)}</Text>)
              : t.medications ? <Text style={styles.entryMeta}>Medications: {t.medications}</Text> : null}
            {t.followUpDate ? <Text style={styles.entryMeta}>🔁 Follow-up: {fmt(t.followUpDate)}</Text> : null}
            {t.attachments?.map((a, i) => <Text key={a.url} style={styles.attachLink} onPress={() => Linking.openURL(a.url)}>{a.kind === 'video' ? '🎬' : a.kind === 'document' ? '📄' : '🖼️'} {a.label || `File ${i + 1}`}</Text>)}
            {t.notes ? <Text style={styles.entryNotes}>{t.notes}</Text> : null}
            {t.createdByName ? <Text style={styles.entryNotes}>By {t.createdByName}</Text> : null}
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.actBtn} onPress={() => printVisit(t, 'case', 'pdf')}><Text style={styles.actText}>📄 Case PDF</Text></TouchableOpacity>
              <TouchableOpacity style={styles.actBtn} onPress={() => printVisit(t, 'rx', 'pdf')}><Text style={styles.actText}>℞ Prescription</Text></TouchableOpacity>
              <TouchableOpacity style={styles.actBtn} onPress={() => printVisit(t, 'case', 'print')}><Text style={styles.actText}>🖨️ Print</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.actBtn, { borderColor: '#25D366' }]} onPress={() => whatsAppVisit(t)}><Text style={[styles.actText, { color: '#128C7E' }]}>WhatsApp owner</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.actBtn, { borderColor: '#4338CA' }]} onPress={() => billVisit(t)}><Text style={[styles.actText, { color: '#4338CA' }]}>🧾 Bill</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => deleteVisit(t._id)}><Text style={styles.deleteSmall}>Delete</Text></TouchableOpacity>
            </View>
          </View>
        );
      })}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>🩺 Items used from store</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => patient && navigation.navigate('ClinicUse', { patient: { _id: patient._id, name: patient.name, species: patient.species } })}><Text style={styles.addBtnText}>+ Record use</Text></TouchableOpacity>
      </View>
      {used.length === 0 ? <Text style={styles.empty}>Drugs, fluids and consumables used on this patient appear here.</Text> : used.slice(0, 10).map((u) => (
        <View key={u.usage} style={styles.entryCard}>
          <Text style={styles.entryTitle}>{fmt(u.at)} · {u.by}</Text>
          <Text style={styles.entryMeta}>{u.items.map((i: any) => `${i.name} × ${i.quantity}`).join(', ')}{u.note ? ` · ${u.note}` : ''}</Text>
        </View>
      ))}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>🧾 Bills & Payments</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => billVisit()}><Text style={styles.addBtnText}>+ New bill</Text></TouchableOpacity>
      </View>
      {invoices.length === 0 ? <Text style={styles.empty}>No bills yet. Tap “🧾 Bill” on a visit.</Text> : invoices.map((inv) => (
        <View key={inv._id} style={styles.entryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.entryTitle}>{fmt(inv.createdAt)} · {money(inv.total)}</Text>
            <Text style={[styles.statusPill, { color: inv.balance > 0 ? '#B91C1C' : '#059669', borderColor: inv.balance > 0 ? '#B91C1C' : '#059669' }]}>
              {inv.paymentStatus === 'paid' ? 'PAID' : inv.paymentStatus === 'part_paid' ? 'PART PAID' : 'UNPAID'}
            </Text>
          </View>
          {inv.balance > 0 ? <Text style={[styles.entryMeta, { color: '#B91C1C', fontWeight: '800' }]}>Balance {money(inv.balance)}</Text> : null}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actBtn} onPress={() => navigation.navigate('Receipt', { saleId: inv._id })}><Text style={styles.actText}>View / print</Text></TouchableOpacity>
            {inv.balance > 0 ? <TouchableOpacity style={styles.actBtn} onPress={() => setPaying(inv)}><Text style={styles.actText}>💵 Record payment</Text></TouchableOpacity> : null}
          </View>
        </View>
      ))}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>🧪 Lab Results</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAddLx}><Text style={styles.addBtnText}>+ Add</Text></TouchableOpacity>
      </View>
      {(!patient.labResults || patient.labResults.length === 0) ? (
        <Text style={styles.empty}>No lab results yet.</Text>
      ) : patient.labResults.map((l) => (
        <View key={l._id} style={styles.entryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.entryTitle}>{l.testName}</Text>
            <Text style={[styles.statusPill, { color: statusColor[l.status || 'pending'], borderColor: statusColor[l.status || 'pending'] }]}>{(l.status || 'pending').toUpperCase()}</Text>
          </View>
          <Text style={styles.entryMeta}>{[l.sampleType, fmt(l.performedAt)].filter(Boolean).join(' · ')}{l.technicianName ? ` · ${l.technicianName}` : ''}</Text>
          {l.results ? <Text style={styles.entryMeta}>Results: {l.results}</Text> : null}
          {l.referenceRange ? <Text style={styles.entryMeta}>Reference: {l.referenceRange}</Text> : null}
          {l.notes ? <Text style={styles.entryNotes}>{l.notes}</Text> : null}
          <View style={styles.rowBetween}>
            {l.attachmentUrl ? <Text style={styles.attachLink} onPress={() => Linking.openURL(l.attachmentUrl!)}>📎 View attachment</Text> : <Text style={styles.entryNotes}>No file attached</Text>}
            <TouchableOpacity onPress={() => deleteLx(l._id)}><Text style={styles.deleteSmall}>Delete</Text></TouchableOpacity>
          </View>
        </View>
      ))}
    </ScrollView>

    <RecordPaymentModal sale={paying} onClose={() => setPaying(null)} onSaved={fetchPatient} />

    {/* Edit patient modal */}
    <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard}>
          <Text style={styles.modalTitle}>Edit Patient</Text>
          <TextInput style={styles.input} placeholder="Patient name" value={eName} onChangeText={setEName} />
          <Dropdown label="Species" value={eSpecies} onChange={(v) => { setESpecies(v); setEBreed(''); }} options={SPECIES} placeholder="Pick species" />
          <Dropdown label="Breed" value={eBreed} onChange={setEBreed} options={breedsFor(eSpecies)} placeholder="Pick breed" />
          <Dropdown label="Sex" value={eSex} onChange={setESex} options={SEX} allowFreeText={false} />
          {GROUP_SPECIES.includes(eSpecies) ? (
            <TextInput style={styles.input} placeholder="Number in flock / herd / pond (leave blank for one animal)" keyboardType="number-pad" value={eGroupCount} onChangeText={setEGroupCount} />
          ) : null}
          <TextInput style={styles.input} placeholder="Date of birth (YYYY-MM-DD)" value={eDob} onChangeText={setEDob} />
          <TextInput style={styles.input} placeholder="Weight (kg)" keyboardType="numeric" value={eWeight} onChangeText={setEWeight} />
          <TextInput style={styles.input} placeholder="Color/markings" value={eColor} onChangeText={setEColor} />
          <TextInput style={styles.input} placeholder="Microchip ID" value={eMicrochip} onChangeText={setEMicrochip} />
          <TextInput style={[styles.input, { borderColor: '#FCA5A5' }]} placeholder="Allergies / alerts (e.g. penicillin, aggressive, MDR1+)" value={eAllergies} onChangeText={setEAllergies} />
          <TextInput style={styles.input} placeholder="Diet / feed" value={eDiet} onChangeText={setEDiet} />
          <TextInput style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]} placeholder="Notes" multiline value={eNotes} onChangeText={setENotes} />
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditOpen(false)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={saving} onPress={submitEdit}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>

    {/* Add vaccination modal */}
    <Modal visible={vxOpen} transparent animationType="slide" onRequestClose={() => setVxOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>New Preventive Care Record</Text>
          <View style={styles.statusRow}>
            {PREVENTIVE_KINDS.map((k) => (
              <TouchableOpacity key={k.value} style={[styles.statusChip, vxKind === k.value && { backgroundColor: TEAL, borderColor: TEAL }]} onPress={() => { setVxKind(k.value); setVxName(''); }}>
                <Text style={[styles.statusChipText, vxKind === k.value && { color: '#fff' }]}>{k.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Dropdown label={vxKind === 'vaccination' ? 'Vaccine' : 'Product'} value={vxName} onChange={setVxName}
            options={vxKind === 'vaccination' ? VACCINES : vxKind === 'deworming' ? DEWORMERS : ECTOPARASITICIDES} placeholder="Pick or type" />
          <TextInput style={styles.input} placeholder="Dose given (e.g. 1 tab, 2 ml) — optional" value={vxDose} onChangeText={setVxDose} />
          {vxKind === 'vaccination' ? <TextInput style={styles.input} placeholder="Batch / lot no. (optional)" value={vxBatch} onChangeText={setVxBatch} /> : null}
          <TextInput style={styles.input} placeholder="Date given (YYYY-MM-DD)" value={vxDate} onChangeText={setVxDate} />
          <Text style={styles.fieldLabel}>Next due (owner + you get a reminder)</Text>
          <View style={styles.statusRow}>
            {[['2 wks', 14], ['3 wks', 21], ['1 mo', 30], ['3 mo', 91], ['6 mo', 182], ['1 yr', 365]].map(([l, d]) => (
              <TouchableOpacity key={l as string} style={styles.statusChip} onPress={() => {
                const base = vxDate ? new Date(vxDate) : new Date();
                setVxNextDue(new Date(base.getTime() + (d as number) * 86400000).toISOString().slice(0, 10));
              }}><Text style={styles.statusChipText}>{l}</Text></TouchableOpacity>
            ))}
          </View>
          <TextInput style={styles.input} placeholder="Next due date (YYYY-MM-DD, optional)" value={vxNextDue} onChangeText={setVxNextDue} />
          <TextInput style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]} placeholder="Notes" multiline value={vxNotes} onChangeText={setVxNotes} />
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setVxOpen(false)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={savingVx} onPress={submitVx}>
              {savingVx ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>

    {/* Add lab result modal */}
    <Modal visible={lxOpen} transparent animationType="slide" onRequestClose={() => setLxOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard}>
          <Text style={styles.modalTitle}>New Lab Result</Text>
          <TextInput style={styles.input} placeholder="Test name (e.g. Complete Blood Count)" value={lxTest} onChangeText={setLxTest} />
          <TextInput style={styles.input} placeholder="Sample type (e.g. Blood, Urine)" value={lxSample} onChangeText={setLxSample} />
          <TextInput style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]} placeholder="Results / findings" multiline value={lxResults} onChangeText={setLxResults} />
          <TextInput style={styles.input} placeholder="Reference range (optional)" value={lxRef} onChangeText={setLxRef} />

          <Text style={styles.fieldLabel}>Status</Text>
          <View style={styles.statusRow}>
            {LAB_STATUSES.map((s) => (
              <TouchableOpacity key={s} style={[styles.statusChip, lxStatus === s && { backgroundColor: statusColor[s], borderColor: statusColor[s] }]} onPress={() => setLxStatus(s)}>
                <Text style={[styles.statusChipText, lxStatus === s && { color: '#fff' }]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput style={styles.input} placeholder="Uploaded by (technician name)" value={lxTech} onChangeText={setLxTech} />
          <TextInput style={styles.input} placeholder="Date performed (YYYY-MM-DD, optional)" value={lxDate} onChangeText={setLxDate} />
          <TextInput style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]} placeholder="Notes" multiline value={lxNotes} onChangeText={setLxNotes} />

          <TouchableOpacity style={styles.attachBtn} onPress={pickLxAttachment} disabled={lxUploading}>
            {lxUploading ? <ActivityIndicator color={TEAL} /> : <Text style={styles.attachBtnText}>{lxAttachment ? '✓ Photo attached — change' : '📎 Attach result photo'}</Text>}
          </TouchableOpacity>

          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setLxOpen(false)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={savingLx} onPress={submitLx}>
              {savingLx ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },

  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#EEF2F7' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  patientName: { fontSize: 20, fontWeight: '800', color: '#111827' },
  editLink: { color: TEAL, fontWeight: '700', fontSize: 14 },
  infoLine: { fontSize: 14, color: '#374151', marginBottom: 4 },
  notes: { fontSize: 13, color: '#6B7280', marginTop: 6, marginBottom: 8, fontStyle: 'italic' },
  deleteLink: { color: '#B91C1C', fontWeight: '700', fontSize: 13, marginTop: 6 },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#111827', marginTop: 6 },
  addBtn: { backgroundColor: TEAL, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 12 },

  entryCard: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginTop: 8, borderWidth: 1, borderColor: '#EEF2F7' },
  entryTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  entryMeta: { fontSize: 13, color: '#374151', marginTop: 3 },
  entryNotes: { fontSize: 12, color: '#6B7280', marginTop: 4, fontStyle: 'italic' },

  empty: { color: '#9CA3AF', fontSize: 13, marginTop: 8 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '85%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 14 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, fontSize: 15, marginBottom: 12, minHeight: 46 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4, marginBottom: 20 },
  cancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#F3F4F6' },
  cancelBtnText: { color: '#374151', fontWeight: '700' },
  confirmBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: TEAL },
  confirmBtnText: { color: '#fff', fontWeight: '800' },

  patientId: { fontSize: 12, fontWeight: '800', color: TEAL, backgroundColor: '#F0FDFA', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', marginBottom: 6 },
  statusPill: { fontSize: 10, fontWeight: '900', borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  attachLink: { color: TEAL, fontWeight: '700', fontSize: 13, marginTop: 6 },
  deleteSmall: { color: '#B91C1C', fontWeight: '700', fontSize: 12, marginTop: 6 },
  allergy: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', color: '#991B1B', fontWeight: '800', padding: 8, borderRadius: 8, marginBottom: 6 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' },
  actBtn: { borderWidth: 1, borderColor: TEAL, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6 },
  actText: { color: TEAL, fontWeight: '800', fontSize: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#6B7280', marginBottom: 6 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  statusChip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fff' },
  statusChipText: { fontSize: 12, fontWeight: '700', color: '#374151', textTransform: 'capitalize' },
  attachBtn: { borderWidth: 1, borderColor: TEAL, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  attachBtnText: { color: TEAL, fontWeight: '800' },
});
