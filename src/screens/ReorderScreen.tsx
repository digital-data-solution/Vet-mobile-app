/**
 * ReorderScreen — what to order, and the supplier orders already placed.
 *
 * Reorder list: items at/below their low-stock level, or with fewer than 14
 * days left at the last 30 days' rate of use. Suggested quantity ≈ 30 days of
 * use (or the item's usual order size) minus what is already on order. Grouped
 * by supplier → "Create order" makes PO-YYYY-0001, which can be sent on
 * WhatsApp or printed, shows as "on order", and is received into stock.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const ACCENT = '#4338CA';
type Item = { productId: string; name: string; unit?: string; quantity: number; lowStockThreshold: number; usedLast30: number; daysLeft: number | null;
  reason: 'low' | 'running_out'; suggested: number; unitCost: number; supplier: string | null; onOrder: number; onOrderNumber: string | null;
  expiringSoon: { quantity: number; firstExpiry: string } | null };

export default function ReorderScreen() {
  const tr = useTr();
  const [tab, setTab] = useState<'list' | 'orders'>('list');
  const [items, setItems] = useState<Item[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [receiving, setReceiving] = useState<any>(null);

  const load = useCallback(async () => {
    const [r, o] = await Promise.all([
      businessFetch('/api/v1/business/reorder', { method: 'GET' }),
      businessFetch('/api/v1/business/purchase-orders', { method: 'GET' }),
    ]);
    if (r.ok) { const its: Item[] = r.body?.data?.items || []; setItems(its); setQty(Object.fromEntries(its.map((i) => [i.productId, String(i.suggested || '')]))); }
    else if (r.status === 403) showAlert(tr('Not allowed'), r.body?.message || '');
    if (o.ok) setOrders(o.body?.data || []);
    setLoading(false); setRefreshing(false);
  }, [tr]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const groups = useMemo(() => {
    const g: Record<string, Item[]> = {};
    for (const i of items) (g[i.supplier || ''] = g[i.supplier || ''] || []).push(i);
    return Object.entries(g);
  }, [items]);

  const createOrder = async (supplier: string, list: Item[]) => {
    const lines = list.map((i) => ({ productId: i.productId, quantity: parseInt(qty[i.productId] || '0', 10), unitCost: i.unitCost })).filter((l) => l.quantity > 0);
    if (!lines.length) return showAlert(tr('Nothing to order'), tr('Enter a quantity for at least one item.'));
    setBusy(supplier);
    try {
      const res = await businessFetch('/api/v1/business/purchase-orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ supplier: supplier || null, lines }) });
      if (res.ok) { showAlert(tr('Order saved'), tr('{n} is now "on order". Send it to the supplier from the Orders tab.', { n: res.body?.data?.number })); setTab('orders'); load(); }
      else showAlert(tr('Could not save'), res.body?.message || '');
    } finally { setBusy(null); }
  };

  const orderText = (po: any) => [
    `${tr('Order')} ${po.number}${po.supplier ? ` · ${po.supplier}` : ''}`,
    ...po.lines.map((l: any) => `• ${l.name} × ${l.quantity}${l.unit ? ` ${l.unit}` : ''}`),
    po.note ? `\n${po.note}` : '', `\n${tr('Thank you')}`,
  ].filter(Boolean).join('\n');
  const share = (po: any) => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(orderText(po))}`).catch(() => showAlert(tr('Order'), orderText(po)));
  const printOrder = (po: any) => {
    if (typeof window === 'undefined') return showAlert(tr('Order'), orderText(po));
    const w = window.open('', '_blank'); if (!w) return;
    const esc = (x: any) => String(x ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' } as any)[c]);
    w.document.write(`<html><head><title>${esc(po.number)}</title></head><body style="font-family:sans-serif;padding:24px"><h2>${esc(tr('Purchase order'))} ${esc(po.number)}</h2><p>${esc(po.supplier || '')}<br>${new Date(po.createdAt).toLocaleDateString()}</p><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th align="left">${esc(tr('Item'))}</th><th>${esc(tr('Quantity'))}</th></tr>${po.lines.map((l: any) => `<tr><td>${esc(l.name)}</td><td align="center">${esc(l.quantity)} ${esc(l.unit || '')}</td></tr>`).join('')}</table><p>${esc(po.note || '')}</p></body></html>`);
    w.document.close(); w.print();
  };
  const cancel = (po: any) => showAlert(tr('Cancel this order?'), po.number, [
    { text: tr('No'), style: 'cancel' },
    { text: tr('Cancel order'), style: 'destructive', onPress: async () => { await businessFetch(`/api/v1/business/purchase-orders/${po._id}/cancel`, { method: 'POST' }); load(); } },
  ]);

  if (loading) return <View style={st.center}><ActivityIndicator color={ACCENT} /></View>;
  const open = orders.filter((o) => o.status === 'ordered');

  return (
    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
      <View style={st.tabs}>
        <Pressable onPress={() => setTab('list')} style={[st.tab, tab === 'list' && st.tabOn]}><Text style={[st.tabText, tab === 'list' && st.tabTextOn]}>{tr('To order')} · {items.length}</Text></Pressable>
        <Pressable onPress={() => setTab('orders')} style={[st.tab, tab === 'orders' && st.tabOn]}><Text style={[st.tabText, tab === 'orders' && st.tabTextOn]}>{tr('Orders')} · {open.length} {tr('open')}</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
        {tab === 'list' ? (
          <>
            <Text style={st.help}>{tr('Items at their low-stock level, or with less than 2 weeks left at the last 30 days of use. The suggested amount is about a month of use, minus anything already on order. Change any number before saving.')}</Text>
            {items.length === 0 ? <Text style={st.empty}>{tr('Nothing needs ordering right now.')}</Text> : null}
            {groups.map(([supplier, list]) => (
              <View key={supplier || '-'} style={st.group}>
                <Text style={st.groupTitle}>{supplier || tr('No supplier set')}</Text>
                {list.map((i) => (
                  <View key={i.productId} style={st.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.name}>{i.name}</Text>
                      <Text style={st.meta}>{tr('In stock {n}', { n: i.quantity })}{i.unit ? ` ${i.unit}` : ''} · {i.daysLeft != null ? tr('about {d} days left', { d: i.daysLeft }) : tr('at low-stock level ({n})', { n: i.lowStockThreshold })} · {tr('used {n} in 30 days', { n: i.usedLast30 })}</Text>
                      {i.onOrder ? <Text style={st.onOrder}>{tr('{n} already on order ({po})', { n: i.onOrder, po: i.onOrderNumber || '' })}</Text> : null}
                      {i.expiringSoon ? <Text style={st.expiry}>{tr('{n} expire by {date}: use these first', { n: i.expiringSoon.quantity, date: new Date(i.expiringSoon.firstExpiry).toLocaleDateString() })}</Text> : null}
                    </View>
                    <TextInput style={st.qty} value={qty[i.productId] || ''} onChangeText={(v) => setQty({ ...qty, [i.productId]: v.replace(/\D/g, '') })} keyboardType="number-pad" placeholder="0" placeholderTextColor="#9CA3AF" />
                  </View>
                ))}
                <TouchableOpacity style={st.primary} onPress={() => createOrder(supplier, list)} disabled={busy === supplier}>
                  {busy === supplier ? <ActivityIndicator color="#fff" /> : <Text style={st.primaryText}>{tr('Create order')}{supplier ? ` · ${supplier}` : ''}</Text>}
                </TouchableOpacity>
              </View>
            ))}
          </>
        ) : (
          <>
            {orders.length === 0 ? <Text style={st.empty}>{tr('No supplier orders yet.')}</Text> : null}
            {orders.map((po) => (
              <View key={po._id} style={st.group}>
                <View style={st.rowBetween}>
                  <Text style={st.groupTitle}>{po.number}{po.supplier ? ` · ${po.supplier}` : ''}</Text>
                  <Text style={[st.status, po.status === 'ordered' ? st.sOpen : po.status === 'received' ? st.sDone : st.sCancel]}>{tr(po.status === 'ordered' ? 'On order' : po.status === 'received' ? 'Received' : 'Cancelled')}</Text>
                </View>
                <Text style={st.meta}>{new Date(po.createdAt).toLocaleDateString()} · {tr('by {name}', { name: po.createdByName || '—' })}{po.receivedAt ? ` · ${tr('received by {name}', { name: po.receivedByName || '—' })} ${new Date(po.receivedAt).toLocaleDateString()}` : ''}</Text>
                {po.lines.map((l: any) => <Text key={String(l.product)} style={st.line}>• {l.name} × {l.quantity}{po.status === 'received' ? ` (${tr('got {n}', { n: l.receivedQty || 0 })})` : ''}</Text>)}
                {po.status === 'ordered' ? (
                  <View style={st.actions}>
                    <TouchableOpacity style={st.btn} onPress={() => share(po)}><Text style={st.btnText}>{tr('Send on WhatsApp')}</Text></TouchableOpacity>
                    <TouchableOpacity style={st.btn} onPress={() => printOrder(po)}><Text style={st.btnText}>{tr('Print')}</Text></TouchableOpacity>
                    <TouchableOpacity style={[st.btn, st.btnMain]} onPress={() => setReceiving(po)}><Text style={[st.btnText, { color: '#fff' }]}>{tr('Received')}</Text></TouchableOpacity>
                    <TouchableOpacity style={st.btn} onPress={() => cancel(po)}><Text style={[st.btnText, { color: '#DC2626' }]}>{tr('Cancel')}</Text></TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ))}
          </>
        )}
      </ScrollView>
      <ReceiveModal po={receiving} onClose={() => setReceiving(null)} onDone={() => { setReceiving(null); load(); }} />
    </View>
  );
}

function ReceiveModal({ po, onClose, onDone }: { po: any; onClose: () => void; onDone: () => void }) {
  const tr = useTr();
  const [rows, setRows] = useState<Record<string, { quantity: string; lotNumber: string; expiryDate: string; unitCost: string }>>({});
  const [busy, setBusy] = useState(false);
  React.useEffect(() => {
    if (!po) return;
    setRows(Object.fromEntries(po.lines.map((l: any) => [String(l.product), { quantity: String(l.quantity), lotNumber: '', expiryDate: '', unitCost: String(l.unitCost ?? '') }])));
  }, [po]);
  const save = async () => {
    setBusy(true);
    try {
      const lines = Object.entries(rows).map(([productId, r]) => ({ productId, quantity: parseInt(r.quantity || '0', 10), lotNumber: r.lotNumber, expiryDate: /^\d{4}-\d{2}-\d{2}$/.test(r.expiryDate) ? r.expiryDate : undefined, unitCost: r.unitCost }));
      const res = await businessFetch(`/api/v1/business/purchase-orders/${po._id}/receive`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines }) });
      if (res.ok) { showAlert(tr('Stock updated'), tr('{n} item(s) added to stock.', { n: res.body?.received || 0 })); onDone(); }
      else showAlert(tr('Could not receive'), res.body?.message || '');
    } finally { setBusy(false); }
  };
  return (
    <Modal visible={!!po} transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.backdrop}><View style={st.sheet}>
        <Text style={st.groupTitle}>{tr('Receive')} {po?.number}</Text>
        <Text style={st.help}>{tr('Enter what actually arrived. Add the lot number and expiry date (YYYY-MM-DD) for drugs and vaccines.')}</Text>
        <ScrollView style={{ maxHeight: 420 }}>
          {(po?.lines || []).map((l: any) => { const k = String(l.product); const r = rows[k] || { quantity: '', lotNumber: '', expiryDate: '', unitCost: '' }; const set = (p: any) => setRows({ ...rows, [k]: { ...r, ...p } }); return (
            <View key={k} style={{ marginBottom: 12 }}>
              <Text style={st.name}>{l.name}</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <TextInput style={[st.input, { width: 80 }]} value={r.quantity} onChangeText={(v) => set({ quantity: v.replace(/\D/g, '') })} keyboardType="number-pad" placeholder={tr('Qty')} placeholderTextColor="#9CA3AF" />
                <TextInput style={[st.input, { width: 110 }]} value={r.lotNumber} onChangeText={(v) => set({ lotNumber: v })} placeholder={tr('Lot no.')} placeholderTextColor="#9CA3AF" />
                <TextInput style={[st.input, { width: 130 }]} value={r.expiryDate} onChangeText={(v) => set({ expiryDate: v })} placeholder="YYYY-MM-DD" placeholderTextColor="#9CA3AF" />
                <TextInput style={[st.input, { width: 100 }]} value={r.unitCost} onChangeText={(v) => set({ unitCost: v.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad" placeholder={tr('Cost each')} placeholderTextColor="#9CA3AF" />
              </View>
            </View>
          ); })}
        </ScrollView>
        <View style={[st.actions, { justifyContent: 'flex-end' }]}>
          <TouchableOpacity style={st.btn} onPress={onClose}><Text style={st.btnText}>{tr('Cancel')}</Text></TouchableOpacity>
          <TouchableOpacity style={[st.btn, st.btnMain]} onPress={save} disabled={busy}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={[st.btnText, { color: '#fff' }]}>{tr('Add to stock')}</Text>}</TouchableOpacity>
        </View>
      </View></View>
    </Modal>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#E5E7EB' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' }, tabOn: { borderBottomWidth: 3, borderColor: ACCENT },
  tabText: { color: '#6B7280', fontWeight: '600' }, tabTextOn: { color: ACCENT, fontWeight: '800' },
  help: { color: '#6B7280', fontSize: 12, marginBottom: 10 },
  empty: { color: '#6B7280', textAlign: 'center', marginTop: 30 },
  group: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  groupTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderColor: '#F3F4F6' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontWeight: '700', color: '#111827' },
  meta: { color: '#6B7280', fontSize: 12, marginTop: 2 },
  onOrder: { color: '#1D4ED8', fontSize: 12, marginTop: 2 },
  expiry: { color: '#B45309', fontSize: 12, marginTop: 2 },
  qty: { width: 70, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, padding: 8, textAlign: 'center', color: '#111827' },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, padding: 8, color: '#111827' },
  primary: { backgroundColor: ACCENT, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '800' },
  status: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden', fontSize: 12, fontWeight: '700' },
  sOpen: { backgroundColor: '#DBEAFE', color: '#1D4ED8' }, sDone: { backgroundColor: '#DCFCE7', color: '#166534' }, sCancel: { backgroundColor: '#F3F4F6', color: '#6B7280' },
  line: { color: '#374151', marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  btnMain: { backgroundColor: ACCENT, borderColor: ACCENT },
  btnText: { fontWeight: '700', color: '#374151' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
});
