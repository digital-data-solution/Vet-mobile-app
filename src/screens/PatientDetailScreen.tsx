/**
 * PatientDetailScreen.tsx
 *
 * A single patient: profile, treatment history, and vaccination schedule.
 * GET /api/v1/practice/patients/:id returns the patient plus both timelines
 * in one call, so this screen re-fetches everything after any mutation.
 */

import { staffCan } from '../utils/businessSession';
import LabRequestModal from '../components/LabRequestModal';
import { useTr } from '../i18n/tr';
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
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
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
  vaccinationCertificateHtml, healthCertificateHtml, type Certificate, estimateHtml, consentHtml, type EstimateDoc, type ConsentDoc,
} from '../utils/casePrint';
import HealthCertModal from '../components/HealthCertModal';
import ConsentModal from '../components/ConsentModal';
import { printHtml, sharePdf , forPaper } from '../utils/print';

type Treatment = Visit;
interface Vaccination {
  _id: string; kind?: 'vaccination' | 'deworming' | 'ectoparasite'; vaccineName: string; dateGiven?: string;
  nextDueDate?: string; doseGiven?: string; batchNo?: string; notes?: string;
}
interface Problem { _id: string; title: string; status: 'active' | 'chronic' | 'resolved'; since?: string; resolvedAt?: string; notes?: string; addedByName?: string }
interface LabResult {
  _id: string; testName: string; sampleType?: string; results?: string; referenceRange?: string;
  status?: string; performedAt?: string; technicianName?: string; attachmentUrl?: string; notes?: string;
}
interface Patient {
  _id: string; name: string; species?: string; breed?: string; sex?: string; neutered?: boolean;
  dob?: string; weightKg?: number; color?: string; microchipId?: string; notes?: string;
  allergies?: string; isGroup?: boolean; groupCount?: number; diet?: string;
  client?: { _id?: string; name?: string; phone?: string; email?: string; address?: string };
  problems?: Problem[]; certificates?: Certificate[];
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
  const tr = useTr();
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

  const [labReqOpen, setLabReqOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [docs, setDocs] = useState<{ estimates: EstimateDoc[]; consents: ConsentDoc[] }>({ estimates: [], consents: [] });
  const [consentOpen, setConsentOpen] = useState(false);
  const [approveEst, setApproveEst] = useState<EstimateDoc | null>(null);
  const [probText, setProbText] = useState<string | null>(null);
  const [probChronic, setProbChronic] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [clin, setClin] = useState<{ hospitalizations: any[]; surgeries: any[]; grooming: any[]; procedures: any[] } | null>(null);

  const fetchPatient = useCallback(async () => {
    setLoading(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}`, { method: 'GET' });
      if (res.ok && res.body?.data) setPatient(res.body.data);
      else showAlert(tr("Error"), res.body?.message || 'Could not load patient.');
      businessFetch(`/api/v1/practice/patients/${patientId}/documents`, { method: 'GET' })
        .then((r) => { if (r.ok && r.body?.data) setDocs(r.body.data); }).catch(() => {});
      businessFetch(`/api/v1/practice/patients/${patientId}/invoices`, { method: 'GET' })
        .then((r) => { if (r.ok) setInvoices(r.body?.data || []); }).catch(() => {});
      // Opening the record clears this patient's "lab results ready" alert for doctors.
      if (staffCan('clinical')) businessFetch(`/api/v1/practice/patients/${patientId}/lab-seen`, { method: 'POST' }).catch(() => {});
      businessFetch(`/api/v1/practice/patients/${patientId}/clinical`, { method: 'GET' })
        .then((r) => { if (r.ok) setClin(r.body?.data || null); }).catch(() => {});
      businessFetch(`/api/v1/business/clinic-use?patientId=${patientId}`, { method: 'GET' })
        .then((r) => { if (r.ok) setUsed(r.body?.data || []); }).catch(() => {});
    } catch {
      showAlert(tr("Error"), tr("Could not load patient. Pull to refresh."));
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
    if (!eName.trim()) { showAlert(tr("Name required"), 'Enter the patient\'s name.'); return; }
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
      else showAlert(tr("Error"), res.body?.message || 'Could not update patient.');
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    showAlert(
      'Delete Patient?',
      `This removes ${patient?.name} and all their treatment/vaccination history. This cannot be undone.`,
      [
        { text: tr("Cancel"), style: 'cancel' },
        { text: tr("Delete"), style: 'destructive', onPress: doDelete },
      ],
    );
  };

  const doDelete = async () => {
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}`, { method: 'DELETE' });
      if (res.ok && res.body?.success) navigation.goBack();
      else showAlert(tr("Error"), res.body?.message || 'Could not delete patient.');
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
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

  // ── Problem list ──
  const saveProblem = async () => {
    const title = (probText || '').trim();
    if (!title) return;
    const res = await businessFetch(`/api/v1/practice/patients/${patientId}/problems`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, status: probChronic ? 'chronic' : 'active' }),
    });
    if (res.ok) { setProbText(null); setProbChronic(false); setPatient((p) => (p ? { ...p, problems: res.body.data } : p)); }
    else showAlert(tr("Error"), res.body?.message || tr('Please try again.'));
  };
  const setProblemStatus = async (id: string, status: Problem['status']) => {
    const res = await businessFetch(`/api/v1/practice/patients/${patientId}/problems/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    });
    if (res.ok) setPatient((p) => (p ? { ...p, problems: res.body.data } : p));
  };
  const removeProblem = (id: string) => {
    showAlert(tr("Remove problem?"), tr("Only remove a problem entered by mistake. To close it, mark it resolved."), [
      { text: tr("Cancel"), style: 'cancel' },
      { text: tr("Remove"), style: 'destructive', onPress: async () => {
        const res = await businessFetch(`/api/v1/practice/patients/${patientId}/problems/${id}`, { method: 'DELETE' });
        if (res.ok) setPatient((p) => (p ? { ...p, problems: res.body.data } : p));
      } },
    ]);
  };

  // ── Estimates & consent ──
  const liteForNav = () => { if (!patient) return null; const { treatments, vaccinations, labResults, clinic, ...lite } = patient; return lite; };
  const printEstimate = (e: EstimateDoc) => { if (patient) printHtml(estimateHtml(patient, e, patient.clinic), `${e.number} · ${patient.name}`); };
  const printConsent = (c: ConsentDoc) => { if (patient) printHtml(consentHtml(patient, c, patient.clinic), `${c.number} · ${patient.name}`); };
  const declineEstimate = async (e: EstimateDoc) => {
    const res = await businessFetch(`/api/v1/practice/estimates/${e._id}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decline' }) });
    if (res.ok) fetchPatient();
  };
  const estStatus: Record<string, string> = { draft: 'Waiting for owner', approved: 'Approved by owner', declined: 'Declined', billed: 'Billed' };

  // ── Certificates ──
  const printCert = (cert: Certificate) => {
    if (!patient) return;
    const html = cert.kind === 'health'
      ? healthCertificateHtml(patient, patient.vaccinations, cert, patient.clinic)
      : vaccinationCertificateHtml(patient, patient.vaccinations, cert, patient.clinic);
    printHtml(html, `${cert.kind === 'health' ? 'Health certificate' : 'Vaccination certificate'} ${cert.number} · ${patient.name}`);
  };
  const issueVaccinationCert = async () => {
    const res = await businessFetch(`/api/v1/practice/patients/${patientId}/certificates`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'vaccination' }),
    });
    if (res.ok && res.body?.data) { printCert(res.body.data); fetchPatient(); }
    else showAlert(tr("Error"), res.body?.message || tr('Please try again.'));
  };

  const docName = (kind: string, v: Treatment) => `${kind}-${patient?.name || 'patient'}-${(v.date || '').slice(0, 10)}.pdf`.replace(/\s+/g, '-');
  const printVisit = (v: Treatment, kind: 'case' | 'rx', mode: 'print' | 'pdf') => {
    if (!patient) return;
    const html = kind === 'case' ? caseSummaryHtml(patient, v, patient.clinic) : prescriptionHtml(patient, v, patient.clinic);
    const text = visitWhatsAppText(patient, v, patient.clinic);
    // On a computer both buttons open the print window, so use the clinic's printer paper;
    // on a phone the PDF is for sharing and stays full page.
    const paper = mode === 'print' || Platform.OS === 'web' ? (patient.clinic as any)?.paperSize : null;
    const out = forPaper(html, paper, { stack: true });
    if (mode === 'print') printHtml(out, text);
    else sharePdf(out, docName(kind === 'case' ? 'case-summary' : 'prescription', v), text);
  };
  // Owner follow-up link: a private page where the owner sees visits, medicines, what is due.
  const [sharing, setSharing] = useState(false);
  const shareWithOwner = async () => {
    if (!patient) return;
    setSharing(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patient._id}/share`, { method: 'POST' });
      const url = res.body?.data?.url;
      if (!res.ok || !url) { showAlert(tr("Could not save"), res.body?.message || tr("Please check your connection and try again.")); return; }
      const clinicName = patient.clinic?.name || '';
      const text = `${tr("Hello")}${patient.client?.name ? ` ${patient.client.name}` : ''}. ${tr("You can follow {pet}'s treatment, medicines and next vaccine dates here:", { pet: patient.name })} ${url}${clinicName ? `
${clinicName}` : ''}`;
      Linking.openURL(whatsAppLink(patient.client?.phone, text)).catch(() => showAlert(tr("Owner link"), url));
    } finally { setSharing(false); }
  };
  const stopSharing = () => {
    if (!patient) return;
    showAlert(tr("Switch off the owner link?"), tr("The owner will no longer be able to open it. You can send a new link later."), [
      { text: tr("Cancel"), style: 'cancel' },
      { text: tr("Switch off"), style: 'destructive', onPress: async () => {
        const res = await businessFetch(`/api/v1/practice/patients/${patient._id}/share`, { method: 'DELETE' });
        if (res.ok) await fetchPatient(); else showAlert(tr("Error"), res.body?.message || tr("Please check your connection and try again."));
      } },
    ]);
  };
  const whatsAppVisit = (v: Treatment) => {
    if (!patient) return;
    Linking.openURL(whatsAppLink(patient.client?.phone, visitWhatsAppText(patient, v, patient.clinic)))
      .catch(() => showAlert(tr("WhatsApp"), tr("Could not open WhatsApp on this device.")));
  };
  const deleteVisit = (id: string) => {
    showAlert(tr("Delete visit?"), tr("Remove this visit record? This cannot be undone."), [
      { text: tr("Cancel"), style: 'cancel' },
      { text: tr("Delete"), style: 'destructive', onPress: async () => {
        const res = await businessFetch(`/api/v1/practice/treatments/${id}`, { method: 'DELETE' });
        if (res.ok && res.body?.success) await fetchPatient();
        else showAlert(tr("Error"), res.body?.message || 'Could not delete.');
      } },
    ]);
  };

  const openAddVx = () => {
    setVxName(''); setVxDate(new Date().toISOString().slice(0, 10)); setVxNextDue(''); setVxNotes('');
    setVxKind('vaccination'); setVxDose(''); setVxBatch('');
    setVxOpen(true);
  };

  const submitVx = async () => {
    if (!vxName.trim()) { showAlert(tr("Name required"), tr("Pick the vaccine or product that was given.")); return; }
    setSavingVx(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients/${patientId}/vaccinations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: vxKind, vaccineName: vxName.trim(), dateGiven: vxDate || undefined, nextDueDate: vxNextDue || undefined, doseGiven: vxDose, batchNo: vxBatch, notes: vxNotes }),
      });
      if (res.ok && res.body?.success) { setVxOpen(false); await fetchPatient(); }
      else showAlert(tr("Error"), res.body?.message || 'Could not save vaccination record.');
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
    } finally {
      setSavingVx(false);
    }
  };

  const openAddLx = () => {
    setLxTest(''); setLxSample(''); setLxResults(''); setLxRef(''); setLxStatus('pending');
    setLxTech(''); setLxDate(''); setLxNotes(''); setLxAttachment('');
    setLxOpen(true);
  };

  // Lab report, machine printout, X-ray or scan image: photo or PDF, up to 10 MB.
  const pickLxAttachment = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 10 * 1024 * 1024) { showAlert(tr("File too large"), tr("Photos and documents can be up to 10 MB.")); return; }
    const ext = (a.name?.includes('.') ? a.name.split('.').pop() : a.mimeType === 'application/pdf' ? 'pdf' : 'jpg')!.toLowerCase();
    setLxUploading(true);
    try {
      const up = await uploadFile('/api/upload/clinical-file', a.uri, `lab-result.${ext}`, undefined, 'file');
      if (up.ok && up.body?.url) setLxAttachment(up.body.url);
      else showAlert(tr("Upload failed"), up.userMessage || tr('Could not upload the file.'));
    } finally { setLxUploading(false); }
  };

  const submitLx = async () => {
    if (!lxTest.trim()) { showAlert(tr("Test name required"), tr("Enter the test name (e.g. Complete Blood Count).")); return; }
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
      else showAlert(tr("Error"), res.body?.message || 'Could not save lab result.');
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
    } finally { setSavingLx(false); }
  };

  const deleteLx = (id: string) => {
    showAlert(tr("Delete result?"), tr("Remove this lab result?"), [
      { text: tr("Cancel"), style: 'cancel' },
      { text: tr("Delete"), style: 'destructive', onPress: async () => {
        const res = await businessFetch(`/api/v1/practice/lab/${id}`, { method: 'DELETE' });
        if (res.ok && res.body?.success) await fetchPatient();
        else showAlert(tr("Error"), res.body?.message || 'Could not delete.');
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
          {staffCan('reception') ? <TouchableOpacity onPress={openEdit}><Text style={styles.editLink}>{tr("Edit")}</Text></TouchableOpacity> : null}
        </View>
        <Text style={styles.patientId}>ID: {patientCode(patient._id)}</Text>
        {patient.client?.name ? <Text style={styles.infoLine}>{tr("Owner")}: {patient.client.name}{patient.client.phone ? ` · ${patient.client.phone}` : ''}</Text> : null}
        {patient.allergies ? <Text style={styles.allergy}>{tr("Allergies / alerts")}: {patient.allergies}</Text> : null}
        <Text style={styles.infoLine}>{[patient.species ? tr(patient.species) : '', patient.breed, patient.sex && patient.sex !== 'unknown' ? sexLabel(patient.sex, patient.neutered) : ''].filter(Boolean).join(' · ') || tr('No details yet')}</Text>
        {patient.isGroup && patient.groupCount ? <Text style={styles.infoLine}>{tr("Flock / herd")}: {patient.groupCount}</Text> : null}
        {patient.dob ? <Text style={styles.infoLine}>{tr("Born")} {fmt(patient.dob)} ({ageText(patient.dob)})</Text> : null}
        {patient.weightKg ? <Text style={styles.infoLine}>{patient.weightKg} kg</Text> : null}
        {patient.color ? <Text style={styles.infoLine}>{patient.color}</Text> : null}
        {patient.microchipId ? <Text style={styles.infoLine}>{tr("Microchip")}: {patient.microchipId}</Text> : null}
        {patient.diet ? <Text style={styles.infoLine}>{tr("Diet")}: {patient.diet}</Text> : null}
        {patient.notes ? <Text style={styles.notes}>{patient.notes}</Text> : null}
        {staffCan('reception') || staffCan('clinical') ? <View style={styles.shareBox}>
          <TouchableOpacity style={styles.shareBtn} onPress={shareWithOwner} disabled={sharing}>
            <Text style={styles.shareBtnText}>{sharing ? tr("Preparing link…") : tr("Send owner follow-up link")}</Text>
          </TouchableOpacity>
          <Text style={styles.shareHint}>{tr("The owner sees visits, medicines, instructions, vaccines due and lab results on their phone. No login.")}{(patient as any).shareEnabled ? ` ${tr("Opened {n} times.", { n: (patient as any).shareViews || 0 })}` : ''}</Text>
          {(patient as any).shareEnabled ? <Text style={styles.shareOff} onPress={stopSharing}>{tr("Switch off the owner link")}</Text> : null}
        </View> : null}
        {staffCan('reception') ? <TouchableOpacity onPress={confirmDelete}><Text style={styles.deleteLink}>{tr("Delete Patient")}</Text></TouchableOpacity> : null}
      </View>

      {(() => {
        const all = patient.problems || [];
        const open = all.filter((x) => x.status !== 'resolved');
        const closed = all.filter((x) => x.status === 'resolved');
        const clin = staffCan('clinical');
        if (!all.length && !clin) return null;
        return (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{tr("Problem list")}</Text>
              {clin && probText === null ? <TouchableOpacity style={styles.addBtn} onPress={() => setProbText('')}><Text style={styles.addBtnText}>{tr("+ Add")}</Text></TouchableOpacity> : null}
            </View>
            {probText !== null ? (
              <View style={{ marginTop: 8 }}>
                <TextInput style={styles.input} value={probText} onChangeText={setProbText} placeholder={tr("e.g. Chronic otitis externa, hip dysplasia")} autoFocus />
                <View style={[styles.rowBetween, { marginTop: 6 }]}>
                  <TouchableOpacity onPress={() => setProbChronic(!probChronic)}><Text style={[styles.probChip, probChronic && styles.probChipOn]}>{tr("Chronic")}</Text></TouchableOpacity>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Text style={styles.linkMuted} onPress={() => setProbText(null)}>{tr("Cancel")}</Text>
                    <Text style={styles.linkTeal} onPress={saveProblem}>{tr("Save")}</Text>
                  </View>
                </View>
              </View>
            ) : null}
            {!open.length && probText === null ? <Text style={styles.empty}>{tr("No open problems.")}</Text> : null}
            {open.map((x) => (
              <View key={x._id} style={styles.probRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.probTitle}>{x.title}{x.status === 'chronic' ? <Text style={styles.probTag}>  {tr("Chronic")}</Text> : null}</Text>
                  <Text style={styles.entryMeta}>{tr("since {date}", { date: fmt(x.since) })}{x.addedByName ? ` · ${x.addedByName}` : ''}</Text>
                </View>
                {clin ? (
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Text style={styles.linkTeal} onPress={() => setProblemStatus(x._id, 'resolved')}>{tr("Resolved")}</Text>
                    <Text style={styles.linkMuted} onPress={() => removeProblem(x._id)}>{tr("Remove")}</Text>
                  </View>
                ) : null}
              </View>
            ))}
            {closed.length ? (
              <>
                <Text style={[styles.linkMuted, { marginTop: 8 }]} onPress={() => setShowResolved(!showResolved)}>{showResolved ? tr("Hide resolved") : tr("Resolved ({n})", { n: closed.length })}</Text>
                {showResolved ? closed.map((x) => (
                  <View key={x._id} style={styles.probRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.probTitle, { color: '#71717A', textDecorationLine: 'line-through' }]}>{x.title}</Text>
                      <Text style={styles.entryMeta}>{fmt(x.since)} – {fmt(x.resolvedAt)}</Text>
                    </View>
                    {clin ? <Text style={styles.linkTeal} onPress={() => setProblemStatus(x._id, 'active')}>{tr("Reopen")}</Text> : null}
                  </View>
                )) : null}
              </>
            ) : null}
          </View>
        );
      })()}

      <WeightChart points={patient.treatments.filter((t) => t.weightKg).map((t) => ({ date: t.date, weightKg: t.weightKg as number }))} />

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{tr("Vaccines · Deworming · Flea/Tick")}</Text>
        {staffCan('clinical') ? <TouchableOpacity style={styles.addBtn} onPress={openAddVx}><Text style={styles.addBtnText}>{tr("+ Add")}</Text></TouchableOpacity> : null}
      </View>
      {staffCan('clinical') ? (
        <View style={styles.certRow}>
          <TouchableOpacity style={styles.certBtn} onPress={issueVaccinationCert}><Text style={styles.certBtnText}>{tr("Vaccination certificate")}</Text></TouchableOpacity>
          <TouchableOpacity style={styles.certBtn} onPress={() => setCertOpen(true)}><Text style={styles.certBtnText}>{tr("Health / travel certificate")}</Text></TouchableOpacity>
        </View>
      ) : null}
      {(patient.certificates || []).length ? (
        <View style={{ marginBottom: 6 }}>
          {[...(patient.certificates || [])].reverse().slice(0, 5).map((c) => (
            <Text key={c.number} style={styles.entryMeta}>
              {c.kind === 'health' ? tr("Health certificate") : tr("Vaccination certificate")} {c.number} · {fmt(c.issuedAt)}{c.destination ? ` · ${c.destination}` : ''}{'  '}
              <Text style={styles.linkTeal} onPress={() => printCert(c)}>{tr("Reprint")}</Text>
            </Text>
          ))}
        </View>
      ) : null}
      {patient.vaccinations.length === 0 ? (
        <Text style={styles.empty}>{tr("No vaccination records yet.")}</Text>
      ) : patient.vaccinations.map((v) => (
        <View key={v._id} style={styles.entryCard}>
          <Text style={styles.entryTitle}>{v.vaccineName}{v.doseGiven ? ` · ${v.doseGiven}` : ''}</Text>
          <Text style={styles.entryMeta}>{tr('Given')} {fmt(v.dateGiven)}{v.nextDueDate ? ` · ${tr('Next due')} ${fmt(v.nextDueDate)}` : ''}{v.batchNo ? ` · ${tr('Batch')} ${v.batchNo}` : ''}</Text>
          {v.notes ? <Text style={styles.entryNotes}>{v.notes}</Text> : null}
        </View>
      ))}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{tr("Visits & Treatment")}</Text>
        {staffCan('clinical') ? <TouchableOpacity style={styles.addBtn} onPress={() => openVisit()}><Text style={styles.addBtnText}>{tr("+ New visit")}</Text></TouchableOpacity> : null}
      </View>
      {patient.treatments.length === 0 ? (
        <Text style={styles.empty}>{tr("No visits yet. Tap “+ New visit” to record a consultation.")}</Text>
      ) : patient.treatments.map((t) => {
        const vit = vitalsList(t.vitals);
        const abnormal = (t.systemExams || []).filter((e) => e.finding === 'abnormal');
        return (
          <View key={t._id} style={styles.entryCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.entryTitle, { flex: 1 }]}>{t.reason || t.visitType || 'Visit'} · {fmt(t.date)}</Text>
              <TouchableOpacity onPress={() => openVisit(t)}><Text style={styles.editLink}>{tr("Edit")}</Text></TouchableOpacity>
            </View>
            {t.weightKg ? <Text style={styles.entryMeta}>{t.weightKg} kg</Text> : null}
            {vit.length ? <Text style={styles.entryMeta}>{vit.join(' · ')}</Text> : null}
            {abnormal.map((e) => <Text key={e.system} style={styles.entryMeta}>• {e.system}: {e.notes || 'abnormal'}</Text>)}
            {t.differentials?.length ? <Text style={styles.entryMeta}>DDx: {t.differentials.join(', ')}</Text> : null}
            {t.diagnosis ? <Text style={styles.entryMeta}>Diagnosis{t.diagnosisStatus ? ` (${t.diagnosisStatus})` : ''}: {t.diagnosis}</Text> : null}
            {t.treatment ? <Text style={styles.entryMeta}>Treatment: {t.treatment}</Text> : null}
            {t.prescriptions?.length
              ? t.prescriptions.map((r, i) => <Text key={i} style={styles.entryMeta}>℞ {rxLine(r)}</Text>)
              : t.medications ? <Text style={styles.entryMeta}>Medications: {t.medications}</Text> : null}
            {t.followUpDate ? <Text style={styles.entryMeta}>Follow-up: {fmt(t.followUpDate)}</Text> : null}
            {t.attachments?.map((a, i) => <Text key={a.url} style={styles.attachLink} onPress={() => Linking.openURL(a.url)}>{a.label || `File ${i + 1}`}</Text>)}
            {t.notes ? <Text style={styles.entryNotes}>{t.notes}</Text> : null}
            {t.createdByName ? <Text style={styles.entryNotes}>{tr('By {name}', { name: t.createdByName })}</Text> : null}
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.actBtn} onPress={() => printVisit(t, 'case', 'pdf')}><Text style={styles.actText}>{tr("Case PDF")}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.actBtn} onPress={() => printVisit(t, 'rx', 'pdf')}><Text style={styles.actText}>{tr("℞ Prescription")}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.actBtn} onPress={() => printVisit(t, 'case', 'print')}><Text style={styles.actText}>{tr("Print")}</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.actBtn, { borderColor: '#25D366' }]} onPress={() => whatsAppVisit(t)}><Text style={[styles.actText, { color: '#128C7E' }]}>{tr("WhatsApp owner")}</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.actBtn, { borderColor: '#4338CA' }]} onPress={() => billVisit(t)}><Text style={[styles.actText, { color: '#4338CA' }]}>{tr("Bill")}</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => deleteVisit(t._id)}><Text style={styles.deleteSmall}>{tr("Delete")}</Text></TouchableOpacity>
            </View>
          </View>
        );
      })}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{tr("Items used from store")}</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => patient && navigation.navigate('ClinicUse', { patient: { _id: patient._id, name: patient.name, species: patient.species } })}><Text style={styles.addBtnText}>{tr("+ Record use")}</Text></TouchableOpacity>
      </View>
      {used.length === 0 ? <Text style={styles.empty}>{tr("Drugs, fluids and consumables used on this patient appear here.")}</Text> : used.slice(0, 10).map((u) => (
        <View key={u.usage} style={styles.entryCard}>
          <Text style={styles.entryTitle}>{fmt(u.at)} · {u.by}</Text>
          <Text style={styles.entryMeta}>{u.items.map((i: any) => `${i.name} × ${i.quantity}`).join(', ')}{u.note ? ` · ${u.note}` : ''}</Text>
        </View>
      ))}

      {staffCan('reception') || staffCan('clinical') || docs.estimates.length || docs.consents.length ? (
        <>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>{tr("Estimates & consent")}</Text>
            {staffCan('reception') || staffCan('clinical') ? (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity style={styles.addBtnGhost} onPress={() => setConsentOpen(true)}><Text style={styles.addBtnGhostText}>{tr("Consent form")}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('Estimate', { patient: liteForNav() })}><Text style={styles.addBtnText}>{tr("+ Estimate")}</Text></TouchableOpacity>
              </View>
            ) : null}
          </View>
          {!docs.estimates.length && !docs.consents.length ? <Text style={styles.empty}>{tr("No estimates or signed forms yet.")}</Text> : null}
          {docs.estimates.map((e) => (
            <View key={e._id} style={styles.entryCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.entryTitle}>{e.number}{e.title ? ` · ${e.title}` : ''}</Text>
                <Text style={styles.entryTitle}>{money(e.total)}</Text>
              </View>
              <Text style={styles.entryMeta}>{tr(estStatus[e.status] || e.status)}{e.approvedByOwnerName ? ` · ${e.approvedByOwnerName}` : ''} · {fmt(e.approvedAt || e.createdAt)}</Text>
              <View style={{ flexDirection: 'row', gap: 14, marginTop: 6, flexWrap: 'wrap' }}>
                <Text style={styles.linkTeal} onPress={() => printEstimate(e)}>{tr("Print")}</Text>
                {e.status === 'draft' && (staffCan('reception') || staffCan('clinical')) ? <>
                  <Text style={styles.linkTeal} onPress={() => setApproveEst(e)}>{tr("Owner approval")}</Text>
                  <Text style={styles.linkTeal} onPress={() => navigation.navigate('Estimate', { patient: liteForNav(), estimate: e })}>{tr("Edit")}</Text>
                  <Text style={styles.linkMuted} onPress={() => declineEstimate(e)}>{tr("Declined")}</Text>
                </> : null}
                {(e.status === 'approved' || e.status === 'draft') && staffCan('sell') ? <Text style={styles.linkTeal} onPress={() => navigation.navigate('Invoice', { patient: liteForNav(), estimate: e })}>{tr("Bill this estimate")}</Text> : null}
              </View>
            </View>
          ))}
          {docs.consents.map((c) => (
            <View key={c._id} style={styles.entryCard}>
              <Text style={styles.entryTitle}>{c.title}</Text>
              <Text style={styles.entryMeta}>{c.number} · {tr("Signed by {name}", { name: c.ownerName })} · {fmt(c.signedAt)}{c.procedure ? ` · ${c.procedure}` : ''}</Text>
              <Text style={[styles.linkTeal, { marginTop: 6 }]} onPress={() => printConsent(c)}>{tr("Print")}</Text>
            </View>
          ))}
        </>
      ) : null}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{tr("Bills & Payments")}</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => billVisit()}><Text style={styles.addBtnText}>{tr("+ New bill")}</Text></TouchableOpacity>
      </View>
      {invoices.length === 0 ? <Text style={styles.empty}>{tr("No bills yet. Tap “Bill” on a visit.")}</Text> : invoices.map((inv) => (
        <View key={inv._id} style={styles.entryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.entryTitle}>{fmt(inv.createdAt)} · {money(inv.total)}</Text>
            <Text style={[styles.statusPill, { color: inv.balance > 0 ? '#B91C1C' : '#059669', borderColor: inv.balance > 0 ? '#B91C1C' : '#059669' }]}>
              {inv.paymentStatus === 'paid' ? 'PAID' : inv.paymentStatus === 'part_paid' ? 'PART PAID' : 'UNPAID'}
            </Text>
          </View>
          {inv.balance > 0 ? <Text style={[styles.entryMeta, { color: '#B91C1C', fontWeight: '800' }]}>{tr('Balance')} {money(inv.balance)}</Text> : null}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actBtn} onPress={() => navigation.navigate('Receipt', { saleId: inv._id })}><Text style={styles.actText}>{tr("View / print")}</Text></TouchableOpacity>
            {inv.balance > 0 ? <TouchableOpacity style={styles.actBtn} onPress={() => setPaying(inv)}><Text style={styles.actText}>{tr("Record payment")}</Text></TouchableOpacity> : null}
          </View>
        </View>
      ))}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{tr("Lab Results")}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {staffCan('clinical') ? <TouchableOpacity style={styles.addBtnGhost} onPress={() => setLabReqOpen(true)}><Text style={styles.addBtnGhostText}>{tr("Request tests")}</Text></TouchableOpacity> : null}
          {staffCan('lab') ? <TouchableOpacity style={styles.addBtn} onPress={openAddLx}><Text style={styles.addBtnText}>{tr("+ Add")}</Text></TouchableOpacity> : null}
        </View>
      </View>
      {(!patient.labResults || patient.labResults.length === 0) ? (
        <Text style={styles.empty}>{tr("No lab results yet.")}</Text>
      ) : patient.labResults.map((l) => (
        <View key={l._id} style={styles.entryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.entryTitle}>{l.testName}</Text>
            <Text style={[styles.statusPill, { color: statusColor[l.status || 'pending'], borderColor: statusColor[l.status || 'pending'] }]}>{(l.status || 'pending').toUpperCase()}</Text>
          </View>
          <Text style={styles.entryMeta}>{[l.sampleType, fmt(l.performedAt)].filter(Boolean).join(' · ')}{l.technicianName ? ` · ${l.technicianName}` : ''}</Text>
          {(l as any).requestedAt && l.status === 'pending' ? <Text style={[styles.entryMeta, { color: '#B45309' }]}>{tr('Requested by {name} · waiting for the lab', { name: (l as any).requestedByName || '' })}{(l as any).urgent ? ` · ${tr('Urgent')}` : ''}</Text> : null}
          {l.results ? <Text style={styles.entryMeta}>{tr('Results')}: {l.results}</Text> : null}
          {l.referenceRange ? <Text style={styles.entryMeta}>{tr('Reference')}: {l.referenceRange}</Text> : null}
          {l.notes ? <Text style={styles.entryNotes}>{l.notes}</Text> : null}
          <View style={styles.rowBetween}>
            {l.attachmentUrl ? <Text style={styles.attachLink} onPress={() => Linking.openURL(l.attachmentUrl!)}>{tr("View attachment")}</Text> : <Text style={styles.entryNotes}>{tr("No file attached")}</Text>}
            <TouchableOpacity onPress={() => deleteLx(l._id)}><Text style={styles.deleteSmall}>{tr("Delete")}</Text></TouchableOpacity>
          </View>
        </View>
      ))}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>{tr("Ward, surgery & grooming")}</Text>
        {staffCan('clinical') ? <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('Clinical', { tab: 'surgery' })}><Text style={styles.addBtnText}>{tr("Open")}</Text></TouchableOpacity> : null}
      </View>
      {(() => {
        const items: { key: string; when: string; title: string; meta: string }[] = [];
        (clin?.surgeries || []).forEach((x: any) => items.push({ key: 's' + x._id, when: x.date || x.createdAt, title: `${tr('Surgery')}: ${x.procedure}`, meta: [x.category ? tr(x.category) : null, x.surgeon, x.anaesthesia, x.outcome ? tr(x.outcome.charAt(0).toUpperCase() + x.outcome.slice(1)) : null].filter(Boolean).join(' · ') }));
        (clin?.hospitalizations || []).forEach((x: any) => items.push({ key: 'h' + x._id, when: x.admittedAt, title: `${tr('Ward')}: ${x.reason || tr('Admitted')}`, meta: [x.ward, x.status === 'discharged' ? `${tr('Discharged')} ${fmt(x.dischargedAt)}` : tr('In ward now')].filter(Boolean).join(' · ') }));
        (clin?.grooming || []).forEach((x: any) => items.push({ key: 'g' + x._id, when: x.date, title: `${tr('Grooming')}: ${x.service}`, meta: '' }));
        (clin?.procedures || []).forEach((x: any) => items.push({ key: 'p' + x._id, when: x.date, title: `${tr(x.category)}${x.title ? ': ' + x.title : ''}`, meta: '' }));
        items.sort((a, b) => new Date(b.when).getTime() - new Date(a.when).getTime());
        if (!items.length) return <Text style={styles.empty}>{tr("No ward stays, surgeries or grooming yet.")}</Text>;
        return items.map((it) => (
          <View key={it.key} style={styles.entryCard}>
            <Text style={styles.entryTitle}>{it.title}</Text>
            <Text style={styles.entryMeta}>{[fmt(it.when), it.meta].filter(Boolean).join(' · ')}</Text>
          </View>
        ));
      })()}
    </ScrollView>

    <ConsentModal visible={consentOpen} patient={patient} estimates={docs.estimates} onClose={() => setConsentOpen(false)} onDone={(c) => { printConsent(c); fetchPatient(); }} />
    <ConsentModal visible={!!approveEst} mode="estimate" estimate={approveEst} patient={patient} onClose={() => setApproveEst(null)} onDone={() => fetchPatient()} />
    <HealthCertModal patientId={patientId} visible={certOpen} onClose={() => setCertOpen(false)} onIssued={(c) => { printCert(c); fetchPatient(); }} />
    <LabRequestModal patient={patient ? { _id: patient._id, name: patient.name } : null} visible={labReqOpen} onClose={() => setLabReqOpen(false)} onSent={fetchPatient} />
    <RecordPaymentModal sale={paying} onClose={() => setPaying(null)} onSaved={fetchPatient} />

    {/* Edit patient modal */}
    <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard}>
          <Text style={styles.modalTitle}>{tr("Edit Patient")}</Text>
          <TextInput style={styles.input} placeholder={tr("Patient name")} value={eName} onChangeText={setEName} />
          <Dropdown label={tr("Species")} value={eSpecies} onChange={(v) => { setESpecies(v); setEBreed(''); }} options={SPECIES} placeholder={tr("Pick species")} />
          <Dropdown label={tr("Breed")} value={eBreed} onChange={setEBreed} options={breedsFor(eSpecies)} placeholder={tr("Pick breed")} />
          <Dropdown label={tr("Sex")} value={eSex} onChange={setESex} options={SEX} allowFreeText={false} />
          {GROUP_SPECIES.includes(eSpecies) ? (
            <TextInput style={styles.input} placeholder={tr("Number in flock / herd / pond (leave blank for one animal)")} keyboardType="number-pad" value={eGroupCount} onChangeText={setEGroupCount} />
          ) : null}
          <TextInput style={styles.input} placeholder={tr("Date of birth (YYYY-MM-DD)")} value={eDob} onChangeText={setEDob} />
          <TextInput style={styles.input} placeholder={tr("Weight (kg)")} keyboardType="numeric" value={eWeight} onChangeText={setEWeight} />
          <TextInput style={styles.input} placeholder={tr("Color/markings")} value={eColor} onChangeText={setEColor} />
          <TextInput style={styles.input} placeholder={tr("Microchip ID")} value={eMicrochip} onChangeText={setEMicrochip} />
          <TextInput style={[styles.input, { borderColor: '#FCA5A5' }]} placeholder={tr("Allergies / alerts (e.g. penicillin, aggressive, MDR1+)")} value={eAllergies} onChangeText={setEAllergies} />
          <TextInput style={styles.input} placeholder={tr("Diet / feed")} value={eDiet} onChangeText={setEDiet} />
          <TextInput style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]} placeholder={tr("Notes")} multiline value={eNotes} onChangeText={setENotes} />
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditOpen(false)}><Text style={styles.cancelBtnText}>{tr("Cancel")}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={saving} onPress={submitEdit}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>{tr("Save")}</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>

    {/* Add vaccination modal */}
    <Modal visible={vxOpen} transparent animationType="slide" onRequestClose={() => setVxOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>{tr("New Preventive Care Record")}</Text>
          <View style={styles.statusRow}>
            {PREVENTIVE_KINDS.map((k) => (
              <TouchableOpacity key={k.value} style={[styles.statusChip, vxKind === k.value && { backgroundColor: TEAL, borderColor: TEAL }]} onPress={() => { setVxKind(k.value); setVxName(''); }}>
                <Text style={[styles.statusChipText, vxKind === k.value && { color: '#fff' }]}>{k.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Dropdown label={vxKind === 'vaccination' ? 'Vaccine' : 'Product'} value={vxName} onChange={setVxName}
            options={vxKind === 'vaccination' ? VACCINES : vxKind === 'deworming' ? DEWORMERS : ECTOPARASITICIDES} placeholder={tr("Pick or type")} />
          <TextInput style={styles.input} placeholder={tr("Dose given (e.g. 1 tab, 2 ml) — optional")} value={vxDose} onChangeText={setVxDose} />
          {vxKind === 'vaccination' ? <TextInput style={styles.input} placeholder={tr("Batch / lot no. (optional)")} value={vxBatch} onChangeText={setVxBatch} /> : null}
          <TextInput style={styles.input} placeholder={tr("Date given (YYYY-MM-DD)")} value={vxDate} onChangeText={setVxDate} />
          <Text style={styles.fieldLabel}>{tr("Next due (owner + you get a reminder)")}</Text>
          <View style={styles.statusRow}>
            {[['2 wks', 14], ['3 wks', 21], ['1 mo', 30], ['3 mo', 91], ['6 mo', 182], ['1 yr', 365]].map(([l, d]) => (
              <TouchableOpacity key={l as string} style={styles.statusChip} onPress={() => {
                const base = vxDate ? new Date(vxDate) : new Date();
                setVxNextDue(new Date(base.getTime() + (d as number) * 86400000).toISOString().slice(0, 10));
              }}><Text style={styles.statusChipText}>{l}</Text></TouchableOpacity>
            ))}
          </View>
          <TextInput style={styles.input} placeholder={tr("Next due date (YYYY-MM-DD, optional)")} value={vxNextDue} onChangeText={setVxNextDue} />
          <TextInput style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]} placeholder={tr("Notes")} multiline value={vxNotes} onChangeText={setVxNotes} />
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setVxOpen(false)}><Text style={styles.cancelBtnText}>{tr("Cancel")}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={savingVx} onPress={submitVx}>
              {savingVx ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>{tr("Save")}</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>

    {/* Add lab result modal */}
    <Modal visible={lxOpen} transparent animationType="slide" onRequestClose={() => setLxOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard}>
          <Text style={styles.modalTitle}>{tr("New Lab Result")}</Text>
          <TextInput style={styles.input} placeholder={tr("Test name (e.g. Complete Blood Count)")} value={lxTest} onChangeText={setLxTest} />
          <TextInput style={styles.input} placeholder={tr("Sample type (e.g. Blood, Urine)")} value={lxSample} onChangeText={setLxSample} />
          <TextInput style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]} placeholder={tr("Results / findings")} multiline value={lxResults} onChangeText={setLxResults} />
          <TextInput style={styles.input} placeholder={tr("Reference range (optional)")} value={lxRef} onChangeText={setLxRef} />

          <Text style={styles.fieldLabel}>{tr("Status")}</Text>
          <View style={styles.statusRow}>
            {LAB_STATUSES.map((s) => (
              <TouchableOpacity key={s} style={[styles.statusChip, lxStatus === s && { backgroundColor: statusColor[s], borderColor: statusColor[s] }]} onPress={() => setLxStatus(s)}>
                <Text style={[styles.statusChipText, lxStatus === s && { color: '#fff' }]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput style={styles.input} placeholder={tr("Uploaded by (technician name)")} value={lxTech} onChangeText={setLxTech} />
          <TextInput style={styles.input} placeholder={tr("Date performed (YYYY-MM-DD, optional)")} value={lxDate} onChangeText={setLxDate} />
          <TextInput style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]} placeholder={tr("Notes")} multiline value={lxNotes} onChangeText={setLxNotes} />

          <TouchableOpacity style={styles.attachBtn} onPress={pickLxAttachment} disabled={lxUploading}>
            {lxUploading ? <ActivityIndicator color={TEAL} /> : <Text style={styles.attachBtnText}>{lxAttachment ? tr('File attached. Tap to change') : tr('Attach image or PDF (X-ray, scan, machine printout)')}</Text>}
          </TouchableOpacity>

          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setLxOpen(false)}><Text style={styles.cancelBtnText}>{tr("Cancel")}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={savingLx} onPress={submitLx}>
              {savingLx ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>{tr("Save")}</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  shareBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F4F4F5' },
  shareBtn: { backgroundColor: '#0F766E', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  shareBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  shareHint: { color: '#71717A', fontSize: 12, marginTop: 6, lineHeight: 17 },
  shareOff: { color: '#B91C1C', fontSize: 12, fontWeight: '600', marginTop: 6 },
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
  probRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#F4F4F5' },
  probTitle: { fontSize: 14, fontWeight: '600', color: '#18181B' },
  probTag: { fontSize: 11, fontWeight: '600', color: '#B45309' },
  probChip: { fontSize: 12, color: '#52525B', borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  probChipOn: { color: '#fff', backgroundColor: '#B45309', borderColor: '#B45309' },
  linkTeal: { color: '#0F766E', fontWeight: '600', fontSize: 13 },
  linkMuted: { color: '#71717A', fontSize: 13 },
  certRow: { flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  certBtn: { borderWidth: 1, borderColor: '#0F766E', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  certBtnText: { color: '#0F766E', fontWeight: '600', fontSize: 12 },
  addBtnGhost: { borderWidth: 1, borderColor: '#0F766E', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  addBtnGhostText: { color: '#0F766E', fontWeight: '600', fontSize: 12 },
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
