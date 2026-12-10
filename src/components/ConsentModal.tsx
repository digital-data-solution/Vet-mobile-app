// Owner consent: pick the kind, the standard wording fills in (the clinic can
// edit it before signing), the owner reads, ticks, and signs on the screen.
// Also used to approve an estimate (mode="estimate": name + signature only).
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { money } from '../utils/money';
import { useTr } from '../i18n/tr';
import SignaturePad from './SignaturePad';

const ACCENT = '#0F766E';
type Kind = 'surgery' | 'anaesthesia' | 'hospitalisation' | 'euthanasia' | 'other';

const TEMPLATES: Record<Kind, { title: string; body: string }> = {
  surgery: {
    title: 'Consent for surgery and anaesthesia',
    body: 'I am the owner (or the owner\'s authorised agent) of the animal described above. I give permission for the veterinary team to carry out the procedure named above, with general anaesthesia or sedation, and any other treatment the veterinarian believes is needed during the procedure for the animal\'s welfare.\n\nThe procedure, its likely benefits, the possible risks (including bleeding, infection, wound breakdown, reaction to drugs, and, rarely, death under anaesthesia) and other options have been explained to me, and I have had the chance to ask questions.\n\nI understand that no result can be guaranteed. I agree to pay the costs as explained in the estimate, and understand that the final bill may change if more treatment is needed; the clinic will try to contact me first.',
  },
  anaesthesia: {
    title: 'Consent for anaesthesia or sedation',
    body: 'I am the owner (or the owner\'s authorised agent) of the animal described above. I give permission for the animal to be sedated or anaesthetised for the procedure named above.\n\nThe risks have been explained to me, including reaction to drugs, breathing or heart problems and, rarely, death. I have told the clinic about any illness, medicines or previous reactions I know of, and when the animal last ate.\n\nI agree to pay the costs as explained.',
  },
  hospitalisation: {
    title: 'Consent for hospital admission and treatment',
    body: 'I am the owner (or the owner\'s authorised agent) of the animal described above. I agree to its admission to the clinic and to the treatment, tests and nursing care the veterinarian believes are needed.\n\nThe animal\'s condition, the plan, and the expected costs have been explained to me. I understand the clinic will contact me before any major change in treatment or cost, and that I can ask for updates.\n\nI agree to pay for the treatment given and to collect the animal when it is discharged.',
  },
  euthanasia: {
    title: 'Consent for euthanasia',
    body: 'I am the owner (or the owner\'s authorised agent) of the animal described above, and I have the authority to make this decision.\n\nI ask the veterinarian to put the animal to sleep humanely. The reasons and the other options have been explained to me, and I understand this cannot be reversed.\n\nTo the best of my knowledge the animal has not bitten any person or animal in the last 14 days.\n\nI agree to the arrangements for the body as discussed with the clinic, and to pay the costs as explained.',
  },
  other: { title: 'Owner consent', body: 'I am the owner (or the owner\'s authorised agent) of the animal described above. I give permission for the treatment named above. It has been explained to me, including its risks and costs, and I have had the chance to ask questions.' },
};
const KINDS: { key: Kind; label: string }[] = [
  { key: 'surgery', label: 'Surgery' }, { key: 'anaesthesia', label: 'Anaesthesia' }, { key: 'hospitalisation', label: 'Hospital admission' },
  { key: 'euthanasia', label: 'Euthanasia' }, { key: 'other', label: 'Other' },
];

export default function ConsentModal({ visible, patient, estimates, mode = 'consent', estimate, onClose, onDone }: {
  visible: boolean; patient: any; estimates?: any[]; mode?: 'consent' | 'estimate'; estimate?: any;
  onClose: () => void; onDone: (doc: any) => void;
}) {
  const tr = useTr();
  const [kind, setKind] = useState<Kind>('surgery');
  const [title, setTitle] = useState(TEMPLATES.surgery.title);
  const [body, setBody] = useState(TEMPLATES.surgery.body);
  const [procedure, setProcedure] = useState('');
  const [estimateId, setEstimateId] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [sig, setSig] = useState('');
  const [busy, setBusy] = useState(false);
  const [padKey, setPadKey] = useState(0);

  useEffect(() => {
    if (!visible) return;
    setKind('surgery'); setTitle(tr(TEMPLATES.surgery.title)); setBody(tr(TEMPLATES.surgery.body));
    const open = (estimates || []).filter((e) => e.status === 'approved' || e.status === 'draft');
    setEstimateId(open[0]?._id || null); setProcedure(open[0]?.title || '');
    setOwnerName(patient?.client?.name || ''); setOwnerPhone(patient?.client?.phone || '');
    setAgreed(false); setSig(''); setPadKey((k) => k + 1);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickKind = (k: Kind) => { setKind(k); setTitle(tr(TEMPLATES[k].title)); setBody(tr(TEMPLATES[k].body)); };

  const submit = async () => {
    if (!ownerName.trim()) { showAlert(tr('Owner name'), tr("Write the owner's name.")); return; }
    if (!agreed) { showAlert(tr('Owner agreement'), tr('The owner must tick that they have read and agree.')); return; }
    if (sig.length < 20) { showAlert(tr('Signature'), tr('The owner must sign in the box.')); return; }
    setBusy(true);
    try {
      const res = mode === 'estimate'
        ? await businessFetch(`/api/v1/practice/estimates/${estimate._id}/status`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'approve', ownerName: ownerName.trim(), signatureSvg: sig }),
        })
        : await businessFetch(`/api/v1/practice/patients/${patient._id}/consents`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, title, body, procedure, estimateId, ownerName: ownerName.trim(), ownerPhone, signatureSvg: sig }),
        });
      if (res.ok && res.body?.data) { onDone(res.body.data); onClose(); }
      else showAlert(tr('Could not save'), res.body?.message || tr('Please try again.'));
    } finally { setBusy(false); }
  };

  const est = (estimates || []).find((e) => e._id === estimateId);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" scrollEnabled>
            {mode === 'estimate' ? (
              <>
                <Text style={s.title}>{tr('Owner approval')} · {estimate?.number}</Text>
                <Text style={s.body}>{tr('Estimated total')}: {money(estimate?.total || 0)}{estimate?.variancePct ? ` · ${tr('Up to {amount}', { amount: money((estimate?.total || 0) * (1 + estimate.variancePct / 100)) })}` : ''}</Text>
                <Text style={s.hint}>{tr('Show the estimate to the owner (print it if needed), then let them sign.')}</Text>
              </>
            ) : (
              <>
                <Text style={s.title}>{tr('Consent form')}</Text>
                <View style={s.chips}>
                  {KINDS.map((k) => (
                    <TouchableOpacity key={k.key} style={[s.chip, kind === k.key && s.chipOn]} onPress={() => pickKind(k.key)}>
                      <Text style={[s.chipText, kind === k.key && s.chipTextOn]}>{tr(k.label)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput style={s.input} value={procedure} onChangeText={setProcedure} placeholder={tr('Procedure (e.g. Spay, wound repair)')} placeholderTextColor="#A1A1AA" />
                {(estimates || []).length ? (
                  <View style={s.chips}>
                    <Text style={s.hint}>{tr('Estimate')}: </Text>
                    {(estimates || []).filter((e) => e.status !== 'declined').slice(0, 4).map((e) => (
                      <TouchableOpacity key={e._id} style={[s.chip, estimateId === e._id && s.chipOn]} onPress={() => setEstimateId(estimateId === e._id ? null : e._id)}>
                        <Text style={[s.chipText, estimateId === e._id && s.chipTextOn]}>{e.number} · {money(e.total)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}
                <TextInput style={[s.input, { fontWeight: '700' }]} value={title} onChangeText={setTitle} />
                <TextInput style={[s.input, { minHeight: 180, textAlignVertical: 'top' }]} multiline value={body} onChangeText={setBody} />
                {est ? <Text style={s.hint}>{tr('Estimate')} {est.number}: {money(est.total)}{est.variancePct ? ` (${tr('up to {n}% more', { n: est.variancePct })})` : ''}</Text> : null}
              </>
            )}
            <View style={s.row}>
              <TextInput style={[s.input, { flex: 1 }]} value={ownerName} onChangeText={setOwnerName} placeholder={tr("Owner's full name")} placeholderTextColor="#A1A1AA" />
              {mode === 'consent' ? <TextInput style={[s.input, { flex: 1 }]} value={ownerPhone} onChangeText={setOwnerPhone} placeholder={tr('Phone')} placeholderTextColor="#A1A1AA" /> : null}
            </View>
            <View style={s.agreeRow}>
              <Switch value={agreed} onValueChange={setAgreed} trackColor={{ true: ACCENT }} />
              <Text style={s.agreeText}>{mode === 'estimate' ? tr('I have read this estimate and agree to the treatment and costs.') : tr('I have read and understood this form and I agree.')}</Text>
            </View>
            <SignaturePad key={padKey} onChange={setSig} />
            <View style={s.btnRow}>
              <TouchableOpacity style={s.ghost} onPress={onClose}><Text style={s.ghostText}>{tr('Cancel')}</Text></TouchableOpacity>
              <TouchableOpacity style={s.primary} onPress={submit} disabled={busy}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tr('Save signed form')}</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxHeight: '94%' },
  title: { fontSize: 16, fontWeight: '700', color: '#18181B' },
  body: { fontSize: 14, color: '#18181B', marginTop: 6 },
  hint: { fontSize: 12, color: '#71717A', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' },
  chip: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: ACCENT, borderColor: ACCENT },
  chipText: { fontSize: 12, color: '#3F3F46' },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#E4E4E7', borderRadius: 8, padding: 10, marginTop: 8, fontSize: 14, color: '#18181B' },
  row: { flexDirection: 'row', gap: 8 },
  agreeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 12 },
  agreeText: { flex: 1, fontSize: 13, color: '#18181B' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#D4D4D8', borderRadius: 8, padding: 12, alignItems: 'center' },
  ghostText: { color: '#18181B', fontWeight: '600' },
  primary: { flex: 1, backgroundColor: ACCENT, borderRadius: 8, padding: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
});
