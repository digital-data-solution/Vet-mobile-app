/** RecordPaymentModal — take a part / balance payment on a bill. */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { money } from '../utils/money';

const TEAL = '#0D9488';
const METHODS = [['cash', 'Cash'], ['transfer', 'Transfer'], ['card', 'Card / POS']] as const;

export default function RecordPaymentModal({ sale, onClose, onSaved }: {
  sale: { _id: string; balance: number } | null; onClose: () => void; onSaved: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (sale) { setAmount(String(sale.balance)); setMethod('cash'); } }, [sale]);

  const save = async () => {
    if (!sale) return;
    const n = parseFloat(amount.replace(/,/g, ''));
    if (!n || n <= 0) { showAlert('Amount', 'Enter the amount received.'); return; }
    setSaving(true);
    try {
      const res = await businessFetch(`/api/v1/business/sales/${sale._id}/payments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: n, method }),
      });
      if (res.ok && res.body?.success) { onSaved(); onClose(); }
      else showAlert('Could not save', res.body?.message || 'Please try again.');
    } finally { setSaving(false); }
  };

  return (
    <Modal visible={!!sale} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Record payment</Text>
          <Text style={styles.sub}>Balance: {money(sale?.balance || 0)}</Text>
          <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <View style={styles.chips}>
            {METHODS.map(([v, l]) => (
              <TouchableOpacity key={v} style={[styles.chip, method === v && styles.chipOn]} onPress={() => setMethod(v)}>
                <Text style={[styles.chipText, method === v && { color: '#fff' }]}>{l}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancel} onPress={onClose}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity style={styles.ok} onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.okText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  card: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  title: { fontSize: 18, fontWeight: '800', color: '#111827' },
  sub: { color: '#6B7280', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 12, fontSize: 18, marginBottom: 12 },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  chip: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: TEAL, borderColor: TEAL },
  chipText: { fontWeight: '700', color: '#374151' },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  cancel: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#F3F4F6' },
  cancelText: { fontWeight: '700', color: '#374151' },
  ok: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: TEAL },
  okText: { color: '#fff', fontWeight: '800' },
});
