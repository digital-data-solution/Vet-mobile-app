/**
 * ReceiptScreen.tsx — a professional, business-branded receipt for one sale.
 *
 * Shows the shop's own logo + header/footer (from the BusinessProfile the owner
 * sets under Receipt Settings), an itemised list, totals, payment method, the
 * rep who sold it and the customer. "Print / Save" opens the browser print
 * dialog on web (real paper or Save-as-PDF) and the share sheet on phones.
 */
import { useTr } from '../i18n/tr';
import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator, Image, Linking, Modal, ScrollView, TextInput, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { businessFetch } from '../api/client';
import { showAlert } from '../utils/alert';
import { printHtml, sharePdf, emailInvoice, shareText, esc, forPaper } from '../utils/print';
import { money as fmtMoney, setCurrencySymbol } from '../utils/money';
import { whatsAppLink } from '../utils/casePrint';

interface Item { productName: string; quantity: number; unitPrice: number; lineTotal: number; }
interface Sale {
  _id: string; items: Item[]; subtotal: number; discount: number; total: number;
  serviceItems?: { name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  amountPaid?: number; payments?: { amount: number; method: string; at: string }[];
  paymentMethod: string; staffName?: string; customerName?: string; customerPhone?: string;
  note?: string; createdAt: string;
  tax?: { name?: string | null; rate?: number; amount?: number; inclusive?: boolean } | null;
}
interface Business {
  tzOffsetMinutes?: number | null;
  headerName?: string | null; logoUrl?: string | null; addressLine?: string | null;
  phone?: string | null; email?: string | null; footerNote?: string | null;
  currency?: string | null; currencySymbol?: string | null; locale?: string | null;
  paymentDetails?: string | null; vetName?: string | null; vcnNumber?: string | null; paperSize?: string | null;
}
interface PatientInfo { name: string; species?: string | null; breed?: string | null }
interface ZatcaInfo { qrDataUrl: string; signed?: boolean; reportStatus?: string | null; invoiceNo: number; uuid?: string; sellerNameAr?: string | null; vatNumber?: string | null; crNumber?: string | null; address?: string | null }
interface CreditInfo { _id: string; invoiceNo?: number | null; reason: string; total: number; refunded: number; createdAt: string; qrDataUrl?: string | null; signed?: boolean; reportStatus?: string | null }

// Phase 2: has this document reached ZATCA (Fatoora)?
function ZatcaBadge({ status }: { status?: string | null }) {
  const m = status === 'REPORTED' ? { t: '✓ Reported to ZATCA · تم الإبلاغ', c: '#047857' }
    : status === 'REJECTED' ? { t: 'ZATCA rejected — check Receipt Settings', c: '#DC2626' }
      : { t: 'Sending to ZATCA…', c: '#B45309' };
  return <Text style={{ textAlign: 'center', color: m.c, fontSize: 12, fontWeight: '700', marginTop: 4 }}>{m.t}</Text>;
}

// "5 Dec 2026, 09:53" — never 12/5/2026, which reads as 12 May in Nigeria.
// With the business's UTC offset (e.g. Riyadh +180) the time is shown in the
// clinic's own time zone, not the viewer's device zone.
export const fmtWhen = (d: string, offsetMin?: number | null) => (offsetMin == null
  ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : new Date(new Date(d).getTime() + offsetMin * 60000).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
const fmtDay = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const METHOD: Record<string, string> = { cash: 'Cash', transfer: 'Transfer', card: 'Card / POS', wallet: 'Wallet', credit: 'Pay later' };
const methodLabel = (m?: string) => (m ? METHOD[m] || m : '');
interface Props { route: any; navigation: any; }

const naira = (n: number) => fmtMoney(n);

// Stock items and services (consultation, procedures) on one list.
const linesOf = (sale: Sale) => [
  ...(sale.serviceItems || []).map((x) => ({ productName: x.name, quantity: x.quantity, unitPrice: x.unitPrice, lineTotal: x.lineTotal })),
  ...sale.items,
];
const balanceOf = (sale: Sale) => Math.max(0, Math.round(((sale.total || 0) - (sale.amountPaid ?? sale.total)) * 100) / 100);

export default function ReceiptScreen({ route }: Props) {
  const tr = useTr();
  const saleId = route?.params?.saleId as string;
  const [loading, setLoading] = useState(true);
  const [business, setBusiness] = useState<Business>({});
  const [receiptNo, setReceiptNo] = useState('');
  const [sale, setSale] = useState<Sale | null>(null);
  const [patient, setPatient] = useState<PatientInfo | null>(null);
  const [zatca, setZatca] = useState<ZatcaInfo | null>(null);
  const [credit, setCredit] = useState<CreditInfo | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cnReason, setCnReason] = useState('');
  const [cnRefund, setCnRefund] = useState('');
  const [cnSaving, setCnSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await businessFetch(`/api/v1/business/reports/receipt/${saleId}`, { method: 'GET' });
      if (res.ok && res.body?.data) {
        const biz = res.body.data.business || {};
        if (biz.currencySymbol) setCurrencySymbol(biz.currencySymbol);
        setBusiness(biz);
        setReceiptNo(res.body.data.receiptNo || '');
        setSale(res.body.data.sale || null);
        setPatient(res.body.data.patient || null);
        setZatca(res.body.data.zatca || null);
        setCredit(res.body.data.creditNote || null);
      } else {
        showAlert(tr("Not found"), res.body?.message || 'This receipt could not be loaded.');
      }
    } finally { setLoading(false); }
  }, [saleId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const balance = sale ? balanceOf(sale) : 0;
  const paidSoFar = sale ? (sale.amountPaid ?? sale.total) : 0;
  // A bill with money still owed is an INVOICE; once settled it's a RECEIPT.
  // Saudi ZATCA invoices carry the legally required bilingual title.
  const docTitle = zatca ? 'SIMPLIFIED TAX INVOICE' : balance > 0 ? 'INVOICE' : 'RECEIPT';
  const docTitleAr = zatca ? 'فاتورة ضريبية مبسطة' : '';
  const stamp = credit ? 'CANCELLED' : balance <= 0 ? 'PAID' : paidSoFar > 0 ? 'PART PAID' : 'UNPAID';
  const stampColor = credit ? '#6B7280' : balance <= 0 ? '#059669' : '#B91C1C';
  const vat = sale?.tax?.amount ? sale.tax : null;
  const cnNo = credit?.invoiceNo ? `CN-${String(credit.invoiceNo).padStart(6, '0')}` : 'Credit note';

  const issueCreditNote = async () => {
    if (cnReason.trim().length < 3) { showAlert(tr("Reason needed"), tr("Say why this invoice is being cancelled.")); return; }
    setCnSaving(true);
    try {
      const r = await businessFetch(`/api/v1/business/sales/${saleId}/credit-note`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cnReason.trim(), refund: Number(cnRefund) || 0 }),
      });
      if (r.ok && r.body?.success) { setCancelOpen(false); setCnReason(''); setCnRefund(''); load(); }
      else showAlert(tr("Could not cancel"), r.body?.message || 'Please try again.');
    } finally { setCnSaving(false); }
  };
  const patientLine = patient ? `${patient.name}${patient.species ? ` (${[patient.species, patient.breed].filter(Boolean).join(' · ')})` : ''}` : '';
  const payments = sale?.payments || [];
  const showPayments = payments.length > 1 || (payments.length === 1 && balance > 0);

  const buildHtml = (): string => {
    if (!sale) return '';
    const b = business;
    const rows = linesOf(sale).map((i) => `
      <tr>
        <td>${esc(i.productName)}</td>
        <td class="c">${i.quantity}</td>
        <td class="r p">${naira(i.unitPrice)}</td>
        <td class="r">${naira(i.lineTotal)}</td>
      </tr>`).join('');
    const when = fmtWhen(sale.createdAt, business.tzOffsetMinutes);
    return `<!doctype html><html><head><meta charset="utf-8"/>
      <meta name="viewport" content="width=device-width,initial-scale=1"/>
      <title>Receipt ${esc(receiptNo)}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; color:#111; margin:0; padding:24px; }
        .wrap { max-width: 380px; margin:0 auto; }
        .center { text-align:center; }
        .logo { max-width:120px; max-height:120px; object-fit:contain; margin:0 auto 8px; display:block; }
        h1 { font-size:20px; margin:0 0 2px; }
        .muted { color:#555; font-size:12px; margin:1px 0; }
        .rno { font-size:12px; color:#111; margin-top:8px; font-weight:600; }
        table { width:100%; border-collapse:collapse; margin-top:14px; font-size:13px; }
        th { text-align:left; border-bottom:2px solid #111; padding:6px 4px; font-size:11px; text-transform:uppercase; letter-spacing:.4px; }
        td { padding:6px 4px; border-bottom:1px solid #eee; }
        td.c, th.c { text-align:center; } td.r, th.r { text-align:right; }
        .totals { margin-top:12px; font-size:14px; }
        .totals div { display:flex; justify-content:space-between; padding:3px 4px; }
        .grand { font-size:18px; font-weight:800; border-top:2px solid #111; margin-top:4px; padding-top:8px; }
        .foot { text-align:center; margin-top:20px; font-size:12px; color:#555; }
        .pill { display:inline-block; border:1px solid #ccc; border-radius:12px; padding:2px 10px; font-size:11px; text-transform:uppercase; }
        .doc { font-size:13px; letter-spacing:2px; font-weight:800; margin-top:10px; }
        .stamp { display:inline-block; border:2px solid ${stampColor}; color:${stampColor}; border-radius:6px; padding:2px 10px; font-weight:900; font-size:12px; margin-top:6px; }
        .pay { margin-top:12px; border:1px dashed #999; border-radius:8px; padding:8px; font-size:12px; }
        .small { font-size:12px; }
      </style></head><body><div class="wrap">
        <div class="center">
          ${b.logoUrl ? `<img class="logo" src="${esc(b.logoUrl)}"/>` : ''}
          <h1>${esc(b.headerName || (patient ? 'Veterinary Clinic' : 'Receipt'))}</h1>
          ${b.addressLine ? `<div class="muted">${esc(b.addressLine)}</div>` : ''}
          ${b.phone ? `<div class="muted">${esc(b.phone)}</div>` : ''}
          ${b.email ? `<div class="muted">${esc(b.email)}</div>` : ''}
          ${zatca?.sellerNameAr ? `<div class="muted" dir="rtl">${esc(zatca.sellerNameAr)}</div>` : ''}
          ${zatca?.vatNumber ? `<div class="muted">VAT No / الرقم الضريبي: ${esc(zatca.vatNumber)}</div>` : ''}
          ${zatca?.crNumber ? `<div class="muted">CR / السجل التجاري: ${esc(zatca.crNumber)}</div>` : ''}
          ${zatca?.address ? `<div class="muted">${esc(zatca.address)}</div>` : ''}
          <div class="doc">${docTitle}</div>
          ${docTitleAr ? `<div class="doc" dir="rtl">${docTitleAr}</div>` : ''}
          <div class="rno">No: ${esc(receiptNo)}</div>
          <div class="muted">${esc(when)}</div>
          <div class="stamp">${stamp}</div>
        </div>
        <table>
          <thead><tr><th>Item</th><th class="c">Qty</th><th class="r p">Price</th><th class="r">Total</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="totals">
          <div><span>Subtotal</span><span>${naira(sale.subtotal)}</span></div>
          ${sale.discount ? `<div><span>${esc(tr("Discount"))}</span><span>-${naira(sale.discount)}</span></div>` : ''}
          ${vat ? `<div><span>${zatca ? 'VAT 15% / ضريبة القيمة المضافة' : `${esc(vat.name || 'Tax')} ${vat.rate || ''}%`}${vat.inclusive ? ' (incl.)' : ''}</span><span>${naira(vat.amount || 0)}</span></div>` : ''}
          <div class="grand"><span>${zatca ? 'TOTAL incl. VAT / الإجمالي' : 'TOTAL'}</span><span>${naira(sale.total)}</span></div>
          ${showPayments ? payments.map((p) => `<div class="small"><span>Paid ${esc(fmtDay(p.at))} · ${esc(methodLabel(p.method))}</span><span>${naira(p.amount)}</span></div>`).join('') : ''}
          ${balance > 0 ? `<div><span>${esc(tr("Total paid"))}</span><span>${naira(sale.amountPaid || 0)}</span></div><div class="grand" style="color:#B91C1C"><span>${esc(tr("BALANCE DUE"))}</span><span>${naira(balance)}</span></div>` : ''}
          ${!showPayments ? `<div style="margin-top:8px"><span>${esc(tr("Payment"))}</span><span class="pill">${esc(methodLabel(sale.paymentMethod))}</span></div>` : ''}
          ${sale.customerName ? `<div><span>${esc(tr("Client"))}</span><span>${esc(sale.customerName)}</span></div>` : ''}
          ${patientLine ? `<div><span>${esc(tr("Patient"))}</span><span>${esc(patientLine)}</span></div>` : ''}
          ${b.vetName ? `<div><span>${esc(tr("Attending vet"))}</span><span>${esc(b.vetName)}${b.vcnNumber ? ` (VCN ${esc(b.vcnNumber)})` : ''}</span></div>` : sale.staffName ? `<div><span>${esc(tr("Served by"))}</span><span>${esc(sale.staffName)}</span></div>` : ''}
        </div>
        ${balance > 0 && b.paymentDetails ? `<div class="pay"><b>${esc(tr("How to pay the balance:"))}</b><br/>${esc(b.paymentDetails)}</div>` : ''}
        ${credit ? `<div class="pay" style="border-color:#6B7280"><b>CANCELLED by ${esc(cnNo)}</b> (${esc(fmtDay(credit.createdAt))})<br/>Reason: ${esc(credit.reason)}${credit.refunded ? `<br/>Refunded: ${naira(credit.refunded)}` : ''}</div>` : ''}
        ${zatca ? `<div class="center" style="margin-top:12px"><img src="${zatca.qrDataUrl}" style="width:150px;height:150px"/></div>` : ''}
        <div class="foot">${esc(b.footerNote || 'Thank you for your patronage!')}</div>
      </div></body></html>`;
  };

  const buildText = (): string => {
    if (!sale) return '';
    const b = business;
    const L: string[] = [];
    L.push((b.headerName || (patient ? 'Veterinary Clinic' : 'Receipt')).toUpperCase());
    L.push(`${docTitle} — ${stamp}`);
    if (b.addressLine) L.push(b.addressLine);
    if (b.phone) L.push(b.phone);
    L.push(`No: ${receiptNo}`);
    L.push(fmtWhen(sale.createdAt, business.tzOffsetMinutes));
    if (sale.customerName) L.push(`Client: ${sale.customerName}`);
    if (patientLine) L.push(`Patient: ${patientLine}`);
    L.push('------------------------------');
    linesOf(sale).forEach((i) => L.push(`${i.quantity} x ${i.productName}  ${naira(i.lineTotal)}`));
    L.push('------------------------------');
    L.push(`Subtotal: ${naira(sale.subtotal)}`);
    if (sale.discount) L.push(`Discount: -${naira(sale.discount)}`);
    if (vat) L.push(`${zatca ? 'VAT 15%' : `${vat.name || 'Tax'} ${vat.rate || ''}%`}: ${naira(vat.amount || 0)}`);
    L.push(`TOTAL${zatca ? ' incl. VAT' : ''}: ${naira(sale.total)}`);
    if (credit) L.push(`CANCELLED by ${cnNo}: ${credit.reason}`);
    if (showPayments) payments.forEach((p) => L.push(`Paid ${fmtDay(p.at)} (${methodLabel(p.method)}): ${naira(p.amount)}`));
    else L.push(`Payment: ${methodLabel(sale.paymentMethod)}`);
    if (balance > 0) { L.push(`Total paid: ${naira(sale.amountPaid || 0)}`); L.push(`BALANCE DUE: ${naira(balance)}`); }
    if (b.vetName) L.push(`Attending vet: ${b.vetName}${b.vcnNumber ? ` (VCN ${b.vcnNumber})` : ''}`);
    else if (sale.staffName) L.push(`Served by: ${sale.staffName}`);
    if (balance > 0 && b.paymentDetails) { L.push(''); L.push(`How to pay the balance: ${b.paymentDetails}`); }
    L.push('');
    L.push(b.footerNote || 'Thank you for your patronage!');
    return L.join('\n');
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#4338CA" /></View>;
  if (!sale) return <View style={styles.center}><Text style={styles.empty}>{tr("Receipt not available.")}</Text></View>;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.paper}>
          {business.logoUrl ? <Image source={{ uri: business.logoUrl }} style={styles.logo} resizeMode="contain" /> : null}
          <Text style={styles.header}>{business.headerName || (patient ? tr('Veterinary Clinic') : tr('Receipt'))}</Text>
          {business.addressLine ? <Text style={styles.muted}>{business.addressLine}</Text> : null}
          {business.phone ? <Text style={styles.muted}>{business.phone}</Text> : null}
          {business.email ? <Text style={styles.muted}>{business.email}</Text> : null}
          {zatca?.sellerNameAr ? <Text style={styles.muted}>{zatca.sellerNameAr}</Text> : null}
          {zatca?.vatNumber ? <Text style={styles.muted}>VAT No / الرقم الضريبي: {zatca.vatNumber}</Text> : null}
          {zatca?.crNumber ? <Text style={styles.muted}>CR / السجل التجاري: {zatca.crNumber}</Text> : null}
          {zatca?.address ? <Text style={styles.muted}>{zatca.address}</Text> : null}
          <Text style={styles.docTitle}>{docTitle}</Text>
          {docTitleAr ? <Text style={styles.docTitle}>{docTitleAr}</Text> : null}
          <Text style={styles.rno}>No: {receiptNo}</Text>
          <Text style={styles.muted}>{fmtWhen(sale.createdAt, business.tzOffsetMinutes)}</Text>
          <Text style={[styles.stamp, { color: stampColor, borderColor: stampColor }]}>{stamp}</Text>

          <View style={styles.hr} />
          {linesOf(sale).map((i, idx) => (
            <View key={idx} style={styles.itemRow}>
              <Text style={styles.itemName}>{i.quantity} × {i.productName}</Text>
              <Text style={styles.itemTotal}>{naira(i.lineTotal)}</Text>
            </View>
          ))}
          <View style={styles.hr} />

          <View style={styles.totRow}><Text style={styles.totLbl}>{tr("Subtotal")}</Text><Text style={styles.totVal}>{naira(sale.subtotal)}</Text></View>
          {sale.discount ? <View style={styles.totRow}><Text style={styles.totLbl}>{tr("Discount")}</Text><Text style={styles.totVal}>-{naira(sale.discount)}</Text></View> : null}
          {vat ? <View style={styles.totRow}><Text style={styles.totLbl}>{zatca ? 'VAT 15% / ضريبة القيمة المضافة' : `${vat.name || 'Tax'} ${vat.rate || ''}%`}{vat.inclusive ? ' (incl.)' : ''}</Text><Text style={styles.totVal}>{naira(vat.amount || 0)}</Text></View> : null}
          <View style={styles.grandRow}><Text style={styles.grandLbl}>{zatca ? 'TOTAL incl. VAT' : 'TOTAL'}</Text><Text style={styles.grandVal}>{naira(sale.total)}</Text></View>
          {showPayments ? payments.map((p, i) => (
            <View key={i} style={styles.totRow}><Text style={styles.totLbl}>{tr('Paid')} {fmtDay(p.at)} · {methodLabel(p.method)}</Text><Text style={styles.totVal}>{naira(p.amount)}</Text></View>
          )) : null}
          {balance > 0 ? (
            <>
              <View style={styles.totRow}><Text style={styles.totLbl}>{tr("Total paid")}</Text><Text style={styles.totVal}>{naira(sale.amountPaid || 0)}</Text></View>
              <View style={styles.grandRow}><Text style={[styles.grandLbl, { color: '#B91C1C' }]}>{tr("BALANCE DUE")}</Text><Text style={[styles.grandVal, { color: '#B91C1C' }]}>{naira(balance)}</Text></View>
            </>
          ) : null}

          {!showPayments ? <View style={styles.metaRow}><Text style={styles.metaLbl}>{tr("Payment")}</Text><Text style={styles.pill}>{methodLabel(sale.paymentMethod)}</Text></View> : null}
          {sale.customerName ? <View style={styles.metaRow}><Text style={styles.metaLbl}>{tr("Client")}</Text><Text style={styles.metaVal}>{sale.customerName}</Text></View> : null}
          {patientLine ? <View style={styles.metaRow}><Text style={styles.metaLbl}>{tr("Patient")}</Text><Text style={styles.metaVal}>{patientLine}</Text></View> : null}
          {business.vetName ? <View style={styles.metaRow}><Text style={styles.metaLbl}>{tr("Attending vet")}</Text><Text style={styles.metaVal}>{business.vetName}{business.vcnNumber ? ` (VCN ${business.vcnNumber})` : ''}</Text></View>
            : sale.staffName ? <View style={styles.metaRow}><Text style={styles.metaLbl}>{tr("Served by")}</Text><Text style={styles.metaVal}>{sale.staffName}</Text></View> : null}
          {balance > 0 && business.paymentDetails ? (
            <View style={styles.payBox}><Text style={styles.payTitle}>{tr("How to pay the balance")}</Text><Text style={styles.payText}>{business.paymentDetails}</Text></View>
          ) : balance > 0 ? <Text style={styles.payHint}>{tr("Tip: add your account details under Receipt Settings → “How clients pay” so they print here.")}</Text> : null}

          {credit ? (
            <View style={[styles.payBox, { borderColor: '#6B7280' }]}>
              <Text style={styles.payTitle}>CANCELLED by {cnNo} · {fmtDay(credit.createdAt)}</Text>
              <Text style={styles.payText}>Reason: {credit.reason}{credit.refunded ? `\nRefunded: ${naira(credit.refunded)}` : ''}</Text>
              {credit.qrDataUrl ? <Image source={{ uri: credit.qrDataUrl }} style={styles.qrSmall} /> : null}
              {credit.signed ? <ZatcaBadge status={credit.reportStatus} /> : null}
            </View>
          ) : null}
          {zatca ? <Image source={{ uri: zatca.qrDataUrl }} style={styles.qr} /> : null}
          {zatca?.signed ? <ZatcaBadge status={zatca.reportStatus} /> : null}
          <Text style={styles.footer}>{business.footerNote || 'Thank you for your patronage!'}</Text>
        </View>
      </ScrollView>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.btnPrimary} onPress={() => printHtml(forPaper(buildHtml(), business.paperSize), buildText())}>
          <Text style={styles.btnPrimaryText}> {tr("Print / Save PDF")}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnGhost} onPress={() => sharePdf(buildHtml(), `Receipt-${receiptNo}.pdf`, buildText())}>
          <Text style={styles.btnGhostText}>{tr("Share")}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.actionsRow2}>
        <TouchableOpacity style={styles.btnText} onPress={() => (sale.customerPhone
          ? Linking.openURL(whatsAppLink(sale.customerPhone, buildText())).catch(() => shareText(buildText(), `${docTitle} ${receiptNo}`))
          : shareText(buildText(), `${docTitle} ${receiptNo}`))}>
          <Text style={styles.btnTextLabel}>{tr("Send to customer")}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnText} onPress={() => emailInvoice({ subject: `Invoice ${receiptNo}`, body: buildText(), html: buildHtml() })}>
          <Text style={styles.btnTextLabel}>{tr("Email invoice")}</Text>
        </TouchableOpacity>
        {!credit ? (
          <TouchableOpacity style={styles.btnText} onPress={() => setCancelOpen(true)}>
            <Text style={[styles.btnTextLabel, { color: '#B91C1C' }]}>{tr("Cancel invoice")}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <Modal visible={cancelOpen} transparent animationType="slide" onRequestClose={() => setCancelOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{tr("Cancel this invoice")}</Text>
            <Text style={styles.sheetHint}>{tr("Issued invoices are never deleted. This makes a credit note that cancels it, keeps both on record, and takes it off your sales and unpaid bills. Stock is not put back automatically — use Stock adjust if goods were returned.")}</Text>
            <TextInput style={styles.input} placeholder={tr("Reason (e.g. wrong patient, service not done)")} value={cnReason} onChangeText={setCnReason} />
            {(sale.amountPaid || 0) > 0 ? (
              <TextInput style={styles.input} placeholder={`Money handed back (up to ${naira(sale.amountPaid || 0)})`} keyboardType="decimal-pad" value={cnRefund} onChangeText={setCnRefund} />
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={styles.sheetCancel} onPress={() => setCancelOpen(false)}><Text style={styles.sheetCancelText}>{tr("Keep invoice")}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.sheetOk} onPress={issueCreditNote} disabled={cnSaving}>
                {cnSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.sheetOkText}>{tr("Issue credit note")}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  qr: { width: 170, height: 170, alignSelf: 'center', marginTop: 14 },
  qrSmall: { width: 90, height: 90, marginTop: 6 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 6 },
  sheetHint: { fontSize: 12, color: '#6B7280', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, padding: 11, fontSize: 15, marginBottom: 10 },
  sheetCancel: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#F3F4F6' },
  sheetCancelText: { fontWeight: '700', color: '#374151' },
  sheetOk: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: '#B91C1C' },
  sheetOkText: { color: '#fff', fontWeight: '800' },
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3F4F6' },
  empty: { color: '#9CA3AF', fontSize: 15 },
  content: { padding: 16, paddingBottom: 24 },

  paper: { backgroundColor: '#fff', borderRadius: 14, padding: 20, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'stretch' },
  logo: { width: 100, height: 100, alignSelf: 'center', marginBottom: 8 },
  docTitle: { textAlign: 'center', fontWeight: '900', letterSpacing: 2, marginTop: 8, color: '#111827' },
  stamp: { alignSelf: 'center', borderWidth: 2, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 2, fontWeight: '900', fontSize: 12, marginTop: 6 },
  payBox: { marginTop: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: '#9CA3AF', borderRadius: 8, padding: 10 },
  payTitle: { fontWeight: '800', color: '#111827', marginBottom: 2 },
  payText: { color: '#374151' },
  payHint: { marginTop: 10, fontSize: 11, color: '#9CA3AF' },
  header: { fontSize: 20, fontWeight: '900', color: '#111827', textAlign: 'center' },
  muted: { fontSize: 12, color: '#6B7280', textAlign: 'center', marginTop: 1 },
  rno: { fontSize: 12.5, color: '#111827', fontWeight: '700', textAlign: 'center', marginTop: 8 },
  hr: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 12 },

  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  itemName: { fontSize: 14, color: '#111827', flex: 1, paddingRight: 8 },
  itemTotal: { fontSize: 14, color: '#111827', fontWeight: '700' },

  totRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  totLbl: { fontSize: 14, color: '#6B7280' },
  totVal: { fontSize: 14, color: '#111827', fontWeight: '600' },
  grandRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 2, borderTopColor: '#111827', marginTop: 6, paddingTop: 8 },
  grandLbl: { fontSize: 18, fontWeight: '900', color: '#111827' },
  grandVal: { fontSize: 18, fontWeight: '900', color: '#111827' },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  metaLbl: { fontSize: 13, color: '#6B7280' },
  metaVal: { fontSize: 13, color: '#111827', fontWeight: '600' },
  pill: { fontSize: 11, color: '#374151', fontWeight: '800', textTransform: 'uppercase', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2, overflow: 'hidden' },

  footer: { textAlign: 'center', color: '#6B7280', fontSize: 12.5, marginTop: 20 },

  actions: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: '#E5E7EB', backgroundColor: '#fff' },
  btnPrimary: { flex: 1, backgroundColor: '#4338CA', borderRadius: 12, padding: 15, alignItems: 'center' },
  btnPrimaryText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  btnGhost: { paddingHorizontal: 22, borderRadius: 12, borderWidth: 1, borderColor: '#4338CA', alignItems: 'center', justifyContent: 'center' },
  btnGhostText: { color: '#4338CA', fontWeight: '900', fontSize: 15 },
  actionsRow2: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingBottom: 16, backgroundColor: '#fff' },
  btnText: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', paddingVertical: 12, alignItems: 'center' },
  btnTextLabel: { color: '#374151', fontWeight: '800', fontSize: 14 },
});
