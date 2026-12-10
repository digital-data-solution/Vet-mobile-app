/**
 * StatementScreen — one client's monthly statement: balance brought forward,
 * every bill and payment in the month with a running balance, and what is
 * still owed. Print / PDF, or send on WhatsApp straight to the client.
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { businessFetch } from '../api/client';
import { printHtml, sharePdf, esc } from '../utils/print';
import { money, setCurrencySymbol } from '../utils/money';
import { whatsAppLink } from '../utils/casePrint';
import { showAlert } from '../utils/alert';
import { useTr } from '../i18n/tr';

const TEAL = '#0D9488';
interface Line { date: string; type: 'bill' | 'payment'; ref: string; saleId: string; patient?: string | null; description: string; charge?: number; paid?: number; balance: number }
interface Data {
  month: string; client: { name: string; phone?: string; email?: string; address?: string };
  business: { headerName?: string | null; logoUrl?: string | null; addressLine?: string | null; phone?: string | null; email?: string | null; paymentDetails?: string | null; currencySymbol?: string | null };
  openingBalance: number; charges: number; paid: number; closingBalance: number; lines: Line[];
}

const thisMonth = () => new Date().toISOString().slice(0, 7);
const shiftMonth = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const monthName = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
const day = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export default function StatementScreen({ route, navigation }: { route: any; navigation: any }) {
  const tr = useTr();
  const clientId = route?.params?.clientId as string;
  const [month, setMonth] = useState(thisMonth());
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await businessFetch(`/api/v1/practice/clients/${clientId}/statement?month=${month}`, { method: 'GET' });
      if (r.ok && r.body?.data) {
        if (r.body.data.business?.currencySymbol) setCurrencySymbol(r.body.data.business.currencySymbol);
        setData(r.body.data);
      } else showAlert(tr("Statement"), r.body?.message || 'Could not load the statement.');
    } finally { setLoading(false); }
  }, [clientId, month]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const title = data ? `Statement — ${data.client.name} — ${monthName(data.month)}` : 'Statement';

  const buildHtml = () => {
    if (!data) return '';
    const b = data.business;
    const rows = data.lines.map((l) => `<tr>
      <td>${esc(day(l.date))}</td>
      <td>${l.type === 'bill' ? `Bill ${esc(l.ref)}${l.patient ? ` · ${esc(l.patient)}` : ''}<div class="d">${esc(l.description)}</div>` : `${esc(l.description)} <span class="d">· ${esc(l.ref)}</span>`}</td>
      <td class="r">${l.type === 'bill' ? money(l.charge || 0) : ''}</td>
      <td class="r">${l.type === 'payment' ? money(l.paid || 0) : ''}</td>
      <td class="r">${money(l.balance)}</td></tr>`).join('');
    return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)}</title><style>
      body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;padding:24px;max-width:720px;margin:0 auto}
      .c{text-align:center}.logo{max-width:90px;max-height:90px;display:block;margin:0 auto 6px}
      h1{font-size:20px;margin:0}.m{color:#555;font-size:12px;margin:1px 0}
      h2{font-size:14px;letter-spacing:2px;margin:14px 0 2px}
      table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}
      th{text-align:left;border-bottom:2px solid #111;padding:5px;font-size:10px;text-transform:uppercase}
      td{padding:5px;border-bottom:1px solid #eee;vertical-align:top}.r{text-align:right}.d{color:#666;font-size:11px}
      .sum{margin-top:12px;font-size:13px}.sum div{display:flex;justify-content:space-between;padding:2px 5px}
      .due{font-weight:900;font-size:16px;border-top:2px solid #111;padding-top:6px!important;${data.closingBalance > 0 ? 'color:#B91C1C' : ''}}
      .pay{margin-top:12px;border:1px dashed #999;border-radius:8px;padding:8px;font-size:12px}
    </style></head><body>
      <div class="c">
        ${b.logoUrl ? `<img class="logo" src="${esc(b.logoUrl)}"/>` : ''}
        <h1>${esc(b.headerName || 'Statement')}</h1>
        ${b.addressLine ? `<div class="m">${esc(b.addressLine)}</div>` : ''}
        ${b.phone ? `<div class="m">${esc(b.phone)}</div>` : ''}
        <h2>STATEMENT OF ACCOUNT</h2>
        <div class="m">${esc(monthName(data.month))}</div>
      </div>
      <p style="font-size:13px"><b>Client:</b> ${esc(data.client.name)}${data.client.phone ? ` · ${esc(data.client.phone)}` : ''}</p>
      <table><thead><tr><th>Date</th><th>Details</th><th class="r">Charged</th><th class="r">Paid</th><th class="r">Balance</th></tr></thead>
      <tbody><tr><td></td><td><i>Balance brought forward</i></td><td></td><td></td><td class="r">${money(data.openingBalance)}</td></tr>${rows}</tbody></table>
      <div class="sum">
        <div><span>Brought forward</span><span>${money(data.openingBalance)}</span></div>
        <div><span>Charged this month</span><span>${money(data.charges)}</span></div>
        <div><span>Paid this month</span><span>-${money(data.paid)}</span></div>
        <div class="due"><span>${data.closingBalance > 0 ? 'BALANCE DUE' : 'BALANCE'}</span><span>${money(data.closingBalance)}</span></div>
      </div>
      ${data.closingBalance > 0 && b.paymentDetails ? `<div class="pay"><b>{tr("How to pay:")}</b><br/>${esc(b.paymentDetails)}</div>` : ''}
      <p class="m c" style="margin-top:18px">Thank you for trusting us with your animals.</p>
    </body></html>`;
  };

  const buildText = () => {
    if (!data) return '';
    const b = data.business;
    const L = [`${(b.headerName || '').toUpperCase()}`, `STATEMENT — ${monthName(data.month)}`, `Client: ${data.client.name}`, '------------------------------',
      `Brought forward: ${money(data.openingBalance)}`];
    data.lines.forEach((l) => L.push(l.type === 'bill'
      ? `${day(l.date)} Bill ${l.ref}${l.patient ? ` (${l.patient})` : ''}: ${money(l.charge || 0)}`
      : `${day(l.date)} Payment: -${money(l.paid || 0)}`));
    L.push('------------------------------');
    L.push(`${data.closingBalance > 0 ? 'BALANCE DUE' : 'Balance'}: ${money(data.closingBalance)}`);
    if (data.closingBalance > 0 && b.paymentDetails) L.push('', `How to pay: ${b.paymentDetails}`);
    L.push('', 'Thank you for trusting us with your animals.');
    return L.join('\n');
  };

  const sendWhatsApp = () => {
    if (!data?.client.phone) { showAlert(tr("No phone"), tr("Add the client’s phone number first.")); return; }
    Linking.openURL(whatsAppLink(data.client.phone, buildText())).catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F3F4F6' }}>
      <View style={styles.monthBar}>
        <TouchableOpacity onPress={() => setMonth((m) => shiftMonth(m, -1))}><Text style={styles.arrow}>‹</Text></TouchableOpacity>
        <Text style={styles.monthText}>{monthName(month)}</Text>
        <TouchableOpacity onPress={() => setMonth((m) => shiftMonth(m, 1))} disabled={month >= thisMonth()}>
          <Text style={[styles.arrow, month >= thisMonth() && { color: '#D1D5DB' }]}>›</Text>
        </TouchableOpacity>
      </View>
      {loading || !data ? <ActivityIndicator color={TEAL} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
          <View style={styles.paper}>
            {data.business.logoUrl ? <Image source={{ uri: data.business.logoUrl }} style={styles.logo} resizeMode="contain" /> : null}
            <Text style={styles.biz}>{data.business.headerName || ''}</Text>
            <Text style={styles.docTitle}>{tr("STATEMENT OF ACCOUNT")}</Text>
            <Text style={styles.muted}>{data.client.name}{data.client.phone ? ` · ${data.client.phone}` : ''}</Text>
            <View style={styles.hr} />
            <View style={styles.row}><Text style={styles.lbl}>{tr("Balance brought forward")}</Text><Text style={styles.val}>{money(data.openingBalance)}</Text></View>
            {data.lines.length === 0 ? <Text style={styles.empty}>{tr("No bills or payments this month.")}</Text> : data.lines.map((l, i) => (
              <TouchableOpacity key={i} style={styles.line} onPress={() => navigation.navigate('Receipt', { saleId: l.saleId })}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lineTitle}>{day(l.date)} · {l.type === 'bill' ? `Bill ${l.ref}${l.patient ? ` · ${l.patient}` : ''}` : 'Payment'}</Text>
                  {l.type === 'bill' ? <Text style={styles.lineDesc} numberOfLines={2}>{l.description}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.amt, l.type === 'payment' && { color: '#059669' }]}>{l.type === 'bill' ? money(l.charge || 0) : `-${money(l.paid || 0)}`}</Text>
                  <Text style={styles.bal}>bal {money(l.balance)}</Text>
                </View>
              </TouchableOpacity>
            ))}
            <View style={styles.hr} />
            <View style={styles.row}><Text style={styles.lbl}>{tr("Charged this month")}</Text><Text style={styles.val}>{money(data.charges)}</Text></View>
            <View style={styles.row}><Text style={styles.lbl}>{tr("Paid this month")}</Text><Text style={styles.val}>-{money(data.paid)}</Text></View>
            <View style={styles.row}>
              <Text style={[styles.due, data.closingBalance > 0 && { color: '#B91C1C' }]}>{data.closingBalance > 0 ? 'BALANCE DUE' : 'BALANCE'}</Text>
              <Text style={[styles.due, data.closingBalance > 0 && { color: '#B91C1C' }]}>{money(data.closingBalance)}</Text>
            </View>
          </View>
        </ScrollView>
      )}
      {data ? (
        <View style={styles.actions}>
          <TouchableOpacity style={styles.primary} onPress={() => printHtml(buildHtml(), buildText())}><Text style={styles.primaryText}>{tr("Print / PDF")}</Text></TouchableOpacity>
          <TouchableOpacity style={styles.ghost} onPress={() => sharePdf(buildHtml(), `Statement-${data.month}.pdf`, buildText())}><Text style={styles.ghostText}>{tr("Share")}</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.ghost, { borderColor: '#25D366' }]} onPress={sendWhatsApp}><Text style={[styles.ghostText, { color: '#128C7E' }]}>{tr("WhatsApp")}</Text></TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 10, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  arrow: { fontSize: 30, color: TEAL, paddingHorizontal: 16, fontWeight: '700' },
  monthText: { fontSize: 16, fontWeight: '900', color: '#111827' },
  paper: { backgroundColor: '#fff', borderRadius: 12, padding: 16 },
  logo: { width: 70, height: 70, alignSelf: 'center', marginBottom: 6 },
  biz: { textAlign: 'center', fontWeight: '900', fontSize: 17, color: '#111827' },
  docTitle: { textAlign: 'center', fontWeight: '900', letterSpacing: 2, marginTop: 8, color: '#111827' },
  muted: { textAlign: 'center', color: '#6B7280', fontSize: 12, marginTop: 2 },
  hr: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  lbl: { color: '#374151' }, val: { color: '#111827', fontWeight: '700' },
  empty: { color: '#9CA3AF', textAlign: 'center', marginVertical: 14 },
  line: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F3F4F6', gap: 8 },
  lineTitle: { fontWeight: '700', color: '#111827', fontSize: 13 },
  lineDesc: { color: '#6B7280', fontSize: 11, marginTop: 2 },
  amt: { fontWeight: '800', color: '#111827' },
  bal: { fontSize: 10, color: '#9CA3AF' },
  due: { fontWeight: '900', fontSize: 16, color: '#111827' },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 8, padding: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  primary: { flex: 1.3, backgroundColor: '#4338CA', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800' },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#4338CA', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ghostText: { color: '#4338CA', fontWeight: '800' },
});
