/**
 * ClientDetailScreen.tsx
 *
 * A vet's client (pet owner): contact info, the reminder-emails opt-in
 * toggle (vet-controlled, off by default — see practice_records memory),
 * and the list of their patients.
 */

import { staffCan } from '../utils/businessSession';
import { useTr } from '../i18n/tr';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import Dropdown from '../components/Dropdown';
import { SPECIES, SEX, GROUP_SPECIES, breedsFor, sexFromLabel } from '../constants/clinicalOptions';

// "8 months" / "2 years" → an approximate date of birth (owners rarely know the exact date).
function dobFromAge(years: string, months: string): string | undefined {
  const y = parseInt(years || '0', 10) || 0; const m = parseInt(months || '0', 10) || 0;
  if (!y && !m) return undefined;
  const d = new Date(); d.setMonth(d.getMonth() - (y * 12 + m));
  return d.toISOString().slice(0, 10);
}

interface Client {
  _id: string; name: string; phone?: string; email?: string; address?: string;
  notes?: string; emailRemindersEnabled?: boolean;
}
interface Patient { _id: string; name: string; species?: string; breed?: string; }

interface Props { route: any; navigation: any; }

const TEAL = '#0D9488';

export default function ClientDetailScreen({ route, navigation }: Props) {
  const tr = useTr();
  const clientId: string = route?.params?.clientId;
  const [client, setClient] = useState<Client | null>(route?.params?.client ?? null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [eName, setEName] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [eNotes, setENotes] = useState('');
  const [eReminders, setEReminders] = useState(false);
  const [saving, setSaving] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pSpecies, setPSpecies] = useState('');
  const [pBreed, setPBreed] = useState('');
  const [pSex, setPSex] = useState('Unknown');
  const [pDob, setPDob] = useState('');
  const [pAgeY, setPAgeY] = useState(''); const [pAgeM, setPAgeM] = useState('');
  const [pAllergies, setPAllergies] = useState(''); const [pCount, setPCount] = useState('');
  const [pWeight, setPWeight] = useState('');
  const [addingPatient, setAddingPatient] = useState(false);

  const fetchPatients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await businessFetch(`/api/v1/practice/patients?clientId=${clientId}`, { method: 'GET' });
      if (res.ok && res.body?.data) setPatients(res.body.data);
    } catch {
      showAlert(tr("Error"), tr("Could not load patients. Pull to refresh."));
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useFocusEffect(useCallback(() => { fetchPatients(); }, [fetchPatients]));

  const openEdit = () => {
    if (!client) return;
    setEName(client.name); setEPhone(client.phone || ''); setEEmail(client.email || '');
    setEAddress(client.address || ''); setENotes(client.notes || '');
    setEReminders(!!client.emailRemindersEnabled);
    setEditOpen(true);
  };

  const submitEdit = async () => {
    if (!eName.trim()) { showAlert(tr("Name required"), 'Enter the client\'s name.'); return; }
    if (eReminders && !eEmail.trim()) { showAlert(tr("Email needed"), tr("Add an email address to enable reminders.")); return; }
    setSaving(true);
    try {
      const res = await businessFetch(`/api/v1/practice/clients/${clientId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: eName.trim(), phone: ePhone, email: eEmail, address: eAddress, notes: eNotes, emailRemindersEnabled: eReminders }),
      });
      if (res.ok && res.body?.success) {
        setClient(res.body.data);
        setEditOpen(false);
      } else {
        showAlert(tr("Error"), res.body?.message || 'Could not update client.');
      }
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    showAlert(
      'Delete Client?',
      `Remove ${client?.name}? You'll need to delete their patients first if they have any on file.`,
      [
        { text: tr("Cancel"), style: 'cancel' },
        { text: tr("Delete"), style: 'destructive', onPress: doDelete },
      ],
    );
  };

  const doDelete = async () => {
    try {
      const res = await businessFetch(`/api/v1/practice/clients/${clientId}`, { method: 'DELETE' });
      if (res.ok && res.body?.success) {
        navigation.goBack();
      } else {
        showAlert(tr("Error"), res.body?.message || 'Could not delete client.');
      }
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
    }
  };

  const openAddPatient = () => {
    setPName(''); setPSpecies(''); setPBreed(''); setPSex('Unknown'); setPDob(''); setPWeight('');
    setPAgeY(''); setPAgeM(''); setPAllergies(''); setPCount('');
    setAddOpen(true);
  };

  const submitAddPatient = async () => {
    if (!pName.trim()) { showAlert(tr("Name required"), 'Enter the patient\'s name.'); return; }
    setAddingPatient(true);
    try {
      const res = await businessFetch('/api/v1/practice/patients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId, name: pName.trim(), species: pSpecies, breed: pBreed, ...sexFromLabel(pSex),
          dob: pDob || dobFromAge(pAgeY, pAgeM), weightKg: pWeight ? parseFloat(pWeight) : undefined,
          allergies: pAllergies || undefined,
          isGroup: !!pCount && parseInt(pCount, 10) > 1, groupCount: pCount ? parseInt(pCount, 10) : undefined,
        }),
      });
      if (res.ok && res.body?.success) {
        setAddOpen(false);
        await fetchPatients();
      } else if (res.status === 402) {
        setAddOpen(false);
        showAlert(
          'Free Limit Reached',
          res.body?.message || 'Upgrade Practice Records to add more patients.',
          [
            { text: tr("Not now"), style: 'cancel' },
            { text: tr("Upgrade"), onPress: () => navigation.navigate('PracticeUpgrade') },
          ],
        );
      } else {
        showAlert(tr("Error"), res.body?.message || 'Could not add patient.');
      }
    } catch {
      showAlert(tr("Error"), tr("Please check your connection and try again."));
    } finally {
      setAddingPatient(false);
    }
  };

  if (!client) {
    return <View style={styles.center}><ActivityIndicator size="large" color={TEAL} /></View>;
  }

  return (
    <>
    <FlatList
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      ListHeaderComponent={
        <>
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.clientName}>{client.name}</Text>
              {staffCan('reception') ? <TouchableOpacity onPress={openEdit}><Text style={styles.editLink}>{tr("Edit")}</Text></TouchableOpacity> : null}
            </View>
            {client.phone ? <Text style={styles.infoLine}>{client.phone}</Text> : null}
            {client.email ? <Text style={styles.infoLine}>{client.email}</Text> : null}
            {client.address ? <Text style={styles.infoLine}>{client.address}</Text> : null}
            {client.notes ? <Text style={styles.notes}>{client.notes}</Text> : null}
            <View style={styles.reminderBadge}>
              <Text style={styles.reminderBadgeText}>
                {client.emailRemindersEnabled ? tr('Reminder emails ON for this client') : tr('Reminder emails OFF for this client')}
              </Text>
            </View>
            <TouchableOpacity style={styles.statementBtn} onPress={() => navigation.navigate('Statement', { clientId })}>
              <Text style={styles.statementText}>{tr("Monthly statement")}</Text>
            </TouchableOpacity>
            {staffCan('reception') ? <TouchableOpacity onPress={confirmDelete}><Text style={styles.deleteLink}>{tr("Delete Client")}</Text></TouchableOpacity> : null}
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>{tr("Patients")}</Text>
            {staffCan('reception') ? <TouchableOpacity style={styles.addBtn} onPress={openAddPatient}>
              <Text style={styles.addBtnText}>{tr("+ Add Patient")}</Text>
            </TouchableOpacity> : null}
          </View>
          {loading && <ActivityIndicator color={TEAL} style={{ marginVertical: 12 }} />}
        </>
      }
      data={patients}
      keyExtractor={(p) => p._id}
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.patientRow}
          onPress={() => navigation.navigate('PatientDetail', { patientId: item._id })}
          activeOpacity={0.8}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.patientName}>{item.name}</Text>
            <Text style={styles.patientMeta}>{[item.species, item.breed].filter(Boolean).join(' · ') || 'No details yet'}</Text>
          </View>
          <Text style={styles.patientArrow}>›</Text>
        </TouchableOpacity>
      )}
      ListEmptyComponent={!loading ? <Text style={styles.empty}>{tr("No patients yet for this client.")}</Text> : null}
    />

    {/* Edit client modal */}
    <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{tr("Edit Client")}</Text>
          <TextInput style={styles.input} placeholder={tr("Client name")} value={eName} onChangeText={setEName} />
          <TextInput style={styles.input} placeholder={tr("Phone")} keyboardType="phone-pad" value={ePhone} onChangeText={setEPhone} />
          <TextInput style={styles.input} placeholder={tr("Email")} keyboardType="email-address" autoCapitalize="none" value={eEmail} onChangeText={setEEmail} />
          <TextInput style={styles.input} placeholder={tr("Address")} value={eAddress} onChangeText={setEAddress} />
          <TextInput style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]} placeholder={tr("Notes")} multiline value={eNotes} onChangeText={setENotes} />
          <View style={styles.reminderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.reminderLabel}>{tr("Send this client reminder emails?")}</Text>
              <Text style={styles.reminderSub}>{tr("Only if you have their consent.")}</Text>
            </View>
            <Switch value={eReminders} onValueChange={setEReminders} trackColor={{ true: TEAL }} />
          </View>
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditOpen(false)}>
              <Text style={styles.cancelBtnText}>{tr("Cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={saving} onPress={submitEdit}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>{tr("Save")}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>

    {/* Add patient modal */}
    <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
      <View style={styles.modalOverlay}>
        <ScrollView style={styles.modalCard} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>{tr("Add Patient")}</Text>
          <TextInput style={styles.input} placeholder={tr("Patient name (or flock / pen name)")} value={pName} onChangeText={setPName} />
          <Dropdown label={tr("Species")} value={pSpecies} onChange={(v) => { setPSpecies(v); setPBreed(''); }} options={SPECIES} placeholder={tr("Pick species")} />
          <Dropdown label={tr("Breed")} value={pBreed} onChange={setPBreed} options={breedsFor(pSpecies)} placeholder={tr("Pick breed")} />
          <Dropdown label={tr("Sex")} value={pSex} onChange={setPSex} options={SEX} allowFreeText={false} />
          {GROUP_SPECIES.includes(pSpecies) ? (
            <TextInput style={styles.input} placeholder={tr("How many in the flock / herd / pond? (blank = one animal)")} keyboardType="number-pad" value={pCount} onChangeText={setPCount} />
          ) : null}
          <Text style={styles.ageLabel}>{tr("Age (approximate is fine)")}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[styles.input, { flex: 1 }]} placeholder={tr("Years")} keyboardType="number-pad" value={pAgeY} onChangeText={setPAgeY} />
            <TextInput style={[styles.input, { flex: 1 }]} placeholder={tr("Months")} keyboardType="number-pad" value={pAgeM} onChangeText={setPAgeM} />
          </View>
          <TextInput style={styles.input} placeholder={tr("…or exact date of birth (YYYY-MM-DD)")} value={pDob} onChangeText={setPDob} />
          <TextInput style={styles.input} placeholder={tr("Weight (kg, optional)")} keyboardType="decimal-pad" value={pWeight} onChangeText={setPWeight} />
          <TextInput style={styles.input} placeholder={tr("Allergies / alerts (optional)")} value={pAllergies} onChangeText={setPAllergies} />
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddOpen(false)}>
              <Text style={styles.cancelBtnText}>{tr("Cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} disabled={addingPatient} onPress={submitAddPatient}>
              {addingPatient ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmBtnText}>{tr("Add Patient")}</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  statementBtn: { alignSelf: 'flex-start', borderWidth: 1, borderColor: '#4338CA', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, marginTop: 10, marginBottom: 6 },
  statementText: { color: '#4338CA', fontWeight: '800', fontSize: 13 },
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },

  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#EEF2F7' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  clientName: { fontSize: 20, fontWeight: '800', color: '#111827' },
  editLink: { color: TEAL, fontWeight: '700', fontSize: 14 },
  infoLine: { fontSize: 14, color: '#374151', marginBottom: 4 },
  notes: { fontSize: 13, color: '#6B7280', marginTop: 6, fontStyle: 'italic' },
  reminderBadge: { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, marginTop: 10, marginBottom: 10 },
  reminderBadgeText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  deleteLink: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },

  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  addBtn: { backgroundColor: TEAL, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },

  patientRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#EEF2F7' },
  patientName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  patientMeta: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  patientArrow: { fontSize: 22, color: '#9CA3AF' },

  empty: { color: '#9CA3AF', fontSize: 14, textAlign: 'center', paddingVertical: 24 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '88%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 14 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, fontSize: 15, marginBottom: 12, minHeight: 46 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 10, padding: 12, marginBottom: 8, gap: 10 },
  reminderLabel: { fontSize: 13, fontWeight: '700', color: '#111827' },
  reminderSub: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  ageLabel: { fontSize: 12, fontWeight: '700', color: '#6B7280', marginBottom: 6 },
  sexRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  sexChip: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', backgroundColor: '#F3F4F6' },
  sexChipActive: { backgroundColor: TEAL },
  sexChipText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  sexChipTextActive: { color: '#fff' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#F3F4F6' },
  cancelBtnText: { color: '#374151', fontWeight: '700' },
  confirmBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: TEAL },
  confirmBtnText: { color: '#fff', fontWeight: '800' },
});
