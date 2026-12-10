/**
 * casePrint.ts — the documents a vet hands to an owner after a visit:
 *   • Case summary (history, vitals, exam, diagnosis, treatment, plan)
 *   • Prescription (drugs, dose, how to give, withdrawal periods)
 * Each comes as branded HTML (→ print / PDF via utils/print) and as plain
 * text for WhatsApp, which is how most Nigerian owners receive things.
 */
import { esc } from './print';
import { money } from './money';

export interface Clinic { name?: string; vetName?: string; address?: string; phone?: string; email?: string; vcnNumber?: string; logoUrl?: string | null; signatureUrl?: string | null; paperSize?: string | null }
export interface Rx {
  drug: string; formulation?: string; strength?: number; strengthUnit?: string; doseMgPerKg?: number; doseMg?: number;
  amount?: number; amountUnit?: string; weightUsedKg?: number; route?: string; frequency?: string; durationDays?: number;
  quantity?: string; instructions?: string; withdrawalMeatDays?: number; withdrawalMilkDays?: number; withdrawalEggDays?: number;
}
export interface Visit {
  _id: string; date: string; visitType?: string; reason?: string; history?: string;
  vitals?: Record<string, any>; systemExams?: { system: string; finding: string; notes?: string }[];
  differentials?: string[]; diagnosis?: string; diagnosisStatus?: string;
  treatment?: string; prescriptions?: Rx[]; medications?: string; plan?: string; ownerInstructions?: string;
  weightKg?: number; notes?: string; followUpDate?: string; createdByName?: string;
  attachments?: { url: string; label?: string; kind?: string }[];
}
export interface PatientLite {
  _id: string; name: string; species?: string; breed?: string; sex?: string; neutered?: boolean; dob?: string;
  weightKg?: number; allergies?: string; isGroup?: boolean; groupCount?: number;
  client?: { name?: string; phone?: string };
}

const fmt = (d?: string) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function ageText(dob?: string): string {
  if (!dob) return '';
  const d = new Date(dob); const now = new Date();
  let months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (now.getDate() < d.getDate()) months -= 1;
  if (months < 0) return '';
  if (months < 1) return `${Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86400000 / 7))} weeks`;
  if (months < 24) return `${months} month${months === 1 ? '' : 's'}`;
  const y = Math.floor(months / 12); const m = months % 12;
  return `${y} yr${m ? ` ${m} mo` : ''}`;
}

const sexText = (p: PatientLite) =>
  p.sex === 'male' ? (p.neutered ? 'Male (neutered)' : 'Male') : p.sex === 'female' ? (p.neutered ? 'Female (spayed)' : 'Female') : '';

export function rxLine(r: Rx): string {
  const parts: string[] = [r.drug];
  if (r.strength && r.strengthUnit) parts.push(`${r.strength} ${r.strengthUnit}`);
  if (r.amount !== undefined && r.amountUnit) parts.push(`— give ${r.amount} ${r.amountUnit}`);
  else if (r.doseMg !== undefined) parts.push(`— ${r.doseMg} mg`);
  if (r.route) parts.push(r.route);
  if (r.frequency) parts.push(r.frequency);
  if (r.durationDays) parts.push(`for ${r.durationDays} day${r.durationDays === 1 ? '' : 's'}`);
  return parts.join(' ');
}
const doseDetail = (r: Rx) => [
  r.doseMgPerKg !== undefined ? `${r.doseMgPerKg} mg/kg` : '',
  r.doseMg !== undefined ? `${r.doseMg} mg per dose` : '',
  r.weightUsedKg ? `(at ${r.weightUsedKg} kg)` : '',
].filter(Boolean).join(' · ');
const withdrawal = (r: Rx) => [
  r.withdrawalMeatDays ? `meat ${r.withdrawalMeatDays} d` : '',
  r.withdrawalMilkDays ? `milk ${r.withdrawalMilkDays} d` : '',
  r.withdrawalEggDays ? `eggs ${r.withdrawalEggDays} d` : '',
].filter(Boolean).join(', ');

const VITAL_LABELS: [string, string, string?][] = [
  ['temperatureC', 'Temp', '°C'], ['heartRate', 'Heart rate', '/min'], ['respiratoryRate', 'Resp. rate', '/min'],
  ['pulseQuality', 'Pulse'], ['mucousMembranes', 'Mucous membranes'], ['crtSec', 'CRT', 's'], ['hydration', 'Hydration'],
  ['lymphNodes', 'Lymph nodes'], ['bodyConditionScore', 'BCS'], ['painScore', 'Pain', '/10'], ['attitude', 'Attitude'],
];
export function vitalsList(v?: Record<string, any>): string[] {
  if (!v) return [];
  return VITAL_LABELS.filter(([k]) => v[k] !== undefined && v[k] !== '').map(([k, label, unit]) =>
    k === 'bodyConditionScore' ? `${label} ${v[k]}/${v.bcsScale || 9}` : `${label} ${v[k]}${unit ? ` ${unit}` : ''}`);
}

// ── HTML ─────────────────────────────────────────────────────────────────────
const css = `
  body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827;margin:28px;font-size:13px;line-height:1.45}
  .head{border-bottom:3px solid #0D9488;padding-bottom:10px;margin-bottom:14px}
  .clinic{font-size:20px;font-weight:800;color:#0D9488}
  .muted{color:#6B7280;font-size:12px}
  h2{font-size:15px;margin:18px 0 6px;color:#0D9488;border-bottom:1px solid #E5E7EB;padding-bottom:3px}
  table{border-collapse:collapse;width:100%}
  td,th{border:1px solid #E5E7EB;padding:6px 8px;text-align:left;vertical-align:top}
  th{background:#F0FDFA;font-size:12px}
  .grid td{border:none;padding:2px 10px 2px 0}
  .alert{background:#FEF2F2;border:1px solid #FCA5A5;color:#991B1B;padding:6px 10px;border-radius:6px;margin:8px 0}
  .sign{margin-top:36px;display:flex;justify-content:space-between}
  .line{border-top:1px solid #111827;width:220px;padding-top:4px;font-size:12px}
  .lbl{display:none}
  .rx{font-size:28px;font-weight:900;color:#0D9488;margin:6px 0}
`;

function header(c: Clinic | null | undefined, title: string, v: Visit) {
  return `<div class="head">
    ${c?.logoUrl ? `<img src="${esc(c.logoUrl)}" style="max-width:80px;max-height:80px;object-fit:contain;display:block;margin:0 auto 4px"/>` : ''}
    <div class="clinic">${esc(c?.name || 'Veterinary Clinic')}</div>
    <div class="muted">${[c?.address, c?.phone, c?.email].filter(Boolean).map(esc).join(' · ')}</div>
    <div style="margin-top:6px"><b>${esc(title)}</b> · ${esc(fmt(v.date))}</div>
  </div>`;
}
function patientBlock(p: PatientLite, v: Visit) {
  const w = v.weightKg || p.weightKg;
  return `<table class="grid"><tr>
    <td><b>Patient:</b> ${esc(p.name)}${p.isGroup && p.groupCount ? ` (${esc(p.groupCount)} birds/animals)` : ''}</td>
    <td><b>Owner:</b> ${esc(p.client?.name || '')}${p.client?.phone ? ` · ${esc(p.client.phone)}` : ''}</td></tr>
    <tr><td><b>Species / breed:</b> ${esc([p.species, p.breed].filter(Boolean).join(' / '))}</td>
    <td><b>Sex / age:</b> ${esc([sexText(p), ageText(p.dob)].filter(Boolean).join(' · '))}${w ? ` · <b>Weight:</b> ${esc(w)} kg` : ''}</td></tr>
  </table>${p.allergies ? `<div class="alert"><b>Allergies / alerts:</b> ${esc(p.allergies)}</div>` : ''}`;
}
function signature(c?: Clinic | null, v?: Visit) {
  const sig = c?.signatureUrl ? `<img src="${esc(c.signatureUrl)}" style="max-height:56px;max-width:220px;object-fit:contain;display:block;margin:0 0 2px auto"/>` : '';
  return `<div class="sign"><div class="line">${esc(c?.vetName || v?.createdByName || 'Veterinarian')}${c?.vcnNumber ? `<br/>VCN No: ${esc(c.vcnNumber)}` : ''}</div>
    <div>${sig}<div class="line">Signature / stamp</div></div></div>`;
}
function rxTable(list: Rx[]) {
  return `<table><tr><th>Drug</th><th>Give</th><th>How / how often</th><th>Days</th><th>Notes</th></tr>
  ${list.map((r) => `<tr>
    <td><b>${esc(r.drug)}</b>${r.formulation ? `<br/><span class="muted">${esc(r.formulation)}${r.strength ? ` ${esc(r.strength)} ${esc(r.strengthUnit || '')}` : ''}</span>` : ''}</td>
    <td>${r.amount !== undefined ? `<b>${esc(r.amount)} ${esc(r.amountUnit || '')}</b>` : r.doseMg !== undefined ? `<b>${esc(r.doseMg)} mg</b>` : ''}<br/><span class="muted">${esc(doseDetail(r))}</span></td>
    <td>${esc([r.route, r.frequency].filter(Boolean).join(' · '))}</td>
    <td>${r.durationDays != null ? `<span class="lbl">Days: </span>${esc(r.durationDays)}` : ''}${r.quantity ? `<br/><span class="muted">Qty: ${esc(r.quantity)}</span>` : ''}</td>
    <td>${esc(r.instructions || '')}${withdrawal(r) ? `<br/><b>Withdrawal:</b> ${esc(withdrawal(r))}` : ''}</td></tr>`).join('')}
  </table>`;
}
const para = (title: string, text?: string) => (text ? `<h2>${esc(title)}</h2><div>${esc(text).replace(/\n/g, '<br/>')}</div>` : '');

export function caseSummaryHtml(p: PatientLite, v: Visit, clinic?: Clinic | null): string {
  const vit = vitalsList(v.vitals);
  const exams = (v.systemExams || []).filter((e) => e.finding !== 'not_examined');
  return `<html><head><meta charset="utf-8"/><style>${css}</style></head><body>
  ${header(clinic, 'Case Summary', v)}
  ${patientBlock(p, v)}
  ${((p as any).problems || []).filter((x: any) => x.status !== 'resolved').length ? `<h2>Problem list</h2><div>${((p as any).problems || []).filter((x: any) => x.status !== 'resolved').map((x: any) => esc(x.title + (x.status === 'chronic' ? ' (chronic)' : ''))).join(' · ')}</div>` : ''}
  ${para('Presenting complaint', [v.visitType, v.reason].filter(Boolean).join(' — '))}
  ${para('History', v.history)}
  ${vit.length ? `<h2>Vital signs</h2><div>${vit.map(esc).join(' · ')}</div>` : ''}
  ${exams.length ? `<h2>Physical examination</h2><table><tr><th>System</th><th>Finding</th></tr>${exams.map((e) =>
    `<tr><td>${esc(e.system)}</td><td>${e.finding === 'normal' ? 'Normal' : '<b>Abnormal</b>'}${e.notes ? ` — ${esc(e.notes)}` : ''}</td></tr>`).join('')}</table>` : ''}
  ${v.differentials?.length ? `<h2>Differential diagnoses</h2><ol>${v.differentials.map((d) => `<li>${esc(d)}</li>`).join('')}</ol>` : ''}
  ${para(v.diagnosisStatus === 'confirmed' ? 'Diagnosis (confirmed)' : v.diagnosisStatus === 'tentative' ? 'Diagnosis (tentative)' : 'Diagnosis', v.diagnosis)}
  ${para('Treatment given', v.treatment)}
  ${v.prescriptions?.length ? `<h2>Prescription</h2>${rxTable(v.prescriptions)}` : para('Medications', v.medications)}
  ${para('Plan', v.plan)}
  ${para('Instructions for the owner', v.ownerInstructions)}
  ${v.followUpDate ? `<h2>Next visit</h2><div><b>${esc(fmt(v.followUpDate))}</b></div>` : ''}
  ${v.attachments?.length ? `<h2>Attachments</h2><ul>${v.attachments.map((f, i) =>
    `<li><a href="${esc(f.url)}">${esc(f.label || `File ${i + 1}`)}</a> (${esc(f.kind || 'file')})</li>`).join('')}</ul>` : ''}
  ${signature(clinic, v)}
  </body></html>`;
}

export function prescriptionHtml(p: PatientLite, v: Visit, clinic?: Clinic | null): string {
  return `<html><head><meta charset="utf-8"/><style>${css}</style></head><body>
  ${header(clinic, 'Prescription', v)}
  ${patientBlock(p, v)}
  <div class="rx">℞</div>
  ${v.prescriptions?.length ? rxTable(v.prescriptions) : `<div>${esc(v.medications || '')}</div>`}
  ${para('Instructions for the owner', v.ownerInstructions)}
  ${v.followUpDate ? `<p><b>Come back on:</b> ${esc(fmt(v.followUpDate))}</p>` : ''}
  <p class="muted">For animal use only. Keep out of reach of children. Finish the full course unless your vet says otherwise.</p>
  ${signature(clinic, v)}
  </body></html>`;
}

// ── Plain text (WhatsApp) ────────────────────────────────────────────────────
export function visitWhatsAppText(p: PatientLite, v: Visit, clinic?: Clinic | null): string {
  const lines: string[] = [];
  lines.push(`*${clinic?.name || 'Your vet'}* — visit summary for *${p.name}* (${fmt(v.date)})`);
  if (v.diagnosis) lines.push(`\n*Diagnosis:* ${v.diagnosis}`);
  if (v.prescriptions?.length) {
    lines.push('\n*Medicines:*');
    v.prescriptions.forEach((r, i) => {
      lines.push(`${i + 1}. ${rxLine(r)}${r.instructions ? ` — ${r.instructions}` : ''}`);
      if (withdrawal(r)) lines.push(`   Withdrawal: ${withdrawal(r)}`);
    });
  } else if (v.medications) lines.push(`\n*Medicines:* ${v.medications}`);
  if (v.ownerInstructions) lines.push(`\n*What to do at home:*\n${v.ownerInstructions}`);
  if (v.followUpDate) lines.push(`\n*Next visit:* ${fmt(v.followUpDate)}`);
  lines.push(`\n${[clinic?.vetName, clinic?.phone].filter(Boolean).join(' · ')}`);
  return lines.join('\n').trim();
}

/** wa.me link to the owner, Nigerian numbers normalised (0803… → 234803…). */
export function whatsAppLink(phone: string | undefined, text: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) digits = '234' + digits.slice(1);
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

// ── Certificates ─────────────────────────────────────────────────────────────
export interface CertVaccination { vaccineName: string; kind?: string; dateGiven?: string; nextDueDate?: string; batchNo?: string; doseGiven?: string }
export interface Certificate {
  kind: 'vaccination' | 'health'; number: string; issuedAt: string; issuedByName?: string; purpose?: string;
  destination?: string; travelDate?: string; transport?: string; validDays?: number; findings?: string; notes?: string;
}
export interface CertPatient extends PatientLite { color?: string; microchipId?: string; client?: { name?: string; phone?: string; address?: string } }

const certCss = css + `
  .title{text-align:center;font-size:20px;font-weight:800;letter-spacing:.5px;margin:10px 0 2px}
  .num{text-align:center;color:#6B7280;font-size:12px;margin-bottom:12px}
  .stmt{border:1px solid #99F6E4;background:#F0FDFA;padding:10px 12px;border-radius:6px;margin:12px 0}
  .foot{margin-top:18px;font-size:11px;color:#6B7280}
`;
function certHeader(c: Clinic | null | undefined) {
  return `<div class="head">
    ${c?.logoUrl ? `<img src="${esc(c.logoUrl)}" style="max-width:80px;max-height:80px;object-fit:contain;display:block;margin:0 auto 4px"/>` : ''}
    <div class="clinic">${esc(c?.name || 'Veterinary Clinic')}</div>
    <div class="muted">${[c?.address, c?.phone, c?.email].filter(Boolean).map(esc).join(' · ')}</div>
  </div>`;
}
function certAnimal(p: CertPatient) {
  return `<h2>Animal</h2><table class="grid">
    <tr><td><b>Name:</b> ${esc(p.name)}${p.isGroup && p.groupCount ? ` (${esc(p.groupCount)} animals)` : ''}</td><td><b>Species / breed:</b> ${esc([p.species, p.breed].filter(Boolean).join(' / '))}</td></tr>
    <tr><td><b>Sex:</b> ${esc(sexText(p) || '—')}</td><td><b>Date of birth / age:</b> ${esc([fmt(p.dob), ageText(p.dob) ? `(${ageText(p.dob)})` : ''].filter(Boolean).join(' ') || '—')}</td></tr>
    <tr><td><b>Colour / markings:</b> ${esc(p.color || '—')}</td><td><b>Microchip:</b> ${esc(p.microchipId || '—')}</td></tr>
    ${p.weightKg ? `<tr><td><b>Weight:</b> ${esc(p.weightKg)} kg</td><td></td></tr>` : ''}
  </table>
  <h2>Owner</h2><table class="grid">
    <tr><td><b>Name:</b> ${esc(p.client?.name || '—')}</td><td><b>Phone:</b> ${esc(p.client?.phone || '—')}</td></tr>
    ${p.client?.address ? `<tr><td colspan="2"><b>Address:</b> ${esc(p.client.address)}</td></tr>` : ''}
  </table>`;
}
function certSign(c: Clinic | null | undefined, cert: Certificate) {
  const sig = c?.signatureUrl ? `<img src="${esc(c.signatureUrl)}" style="max-height:56px;max-width:220px;object-fit:contain;display:block;margin:0 0 2px auto"/>` : '';
  return `<div class="sign"><div class="line">${esc(c?.vetName || cert.issuedByName || 'Veterinarian')}${c?.vcnNumber ? `<br/>VCN No: ${esc(c.vcnNumber)}` : ''}<br/>Date: ${esc(fmt(cert.issuedAt))}</div>
    <div>${sig}<div class="line">Signature / clinic stamp</div></div></div>`;
}
const vxTable = (list: CertVaccination[]) => `<table><tr><th>Date given</th><th>Vaccine / product</th><th>Batch no.</th><th>Valid until / next due</th></tr>
  ${list.map((v) => `<tr><td>${esc(fmt(v.dateGiven))}</td><td><b>${esc(v.vaccineName)}</b>${v.doseGiven ? `<br/><span class="muted">${esc(v.doseGiven)}</span>` : ''}</td><td>${esc(v.batchNo || '—')}</td><td>${esc(fmt(v.nextDueDate) || '—')}</td></tr>`).join('')}
</table>`;

export function vaccinationCertificateHtml(p: CertPatient, vaccinations: CertVaccination[], cert: Certificate, clinic?: Clinic | null): string {
  const vx = vaccinations.filter((v) => !v.kind || v.kind === 'vaccination');
  const other = vaccinations.filter((v) => v.kind === 'deworming' || v.kind === 'ectoparasite');
  return `<html><head><meta charset="utf-8"/><style>${certCss}</style></head><body>
  ${certHeader(clinic)}
  <div class="title">VACCINATION CERTIFICATE</div>
  <div class="num">Certificate no. ${esc(cert.number)}</div>
  ${certAnimal(p)}
  <h2>Vaccinations</h2>${vx.length ? vxTable(vx) : '<div class="muted">No vaccinations recorded.</div>'}
  ${other.length ? `<h2>Deworming and parasite control</h2><table><tr><th>Date</th><th>Product</th><th>Next due</th></tr>${other.map((v) =>
    `<tr><td>${esc(fmt(v.dateGiven))}</td><td>${esc(v.vaccineName)}</td><td>${esc(fmt(v.nextDueDate) || '—')}</td></tr>`).join('')}</table>` : ''}
  <div class="stmt">I certify that the vaccinations listed above were given to the animal described, as recorded in this clinic's records.</div>
  ${certSign(clinic, cert)}
  </body></html>`;
}

export function healthCertificateHtml(p: CertPatient, vaccinations: CertVaccination[], cert: Certificate, clinic?: Clinic | null): string {
  const vx = vaccinations.filter((v) => !v.kind || v.kind === 'vaccination');
  const rabies = vx.filter((v) => /rabies/i.test(v.vaccineName));
  const parasite = vaccinations.filter((v) => v.kind === 'deworming' || v.kind === 'ectoparasite').slice(0, 4);
  const validTo = cert.validDays ? new Date(new Date(cert.issuedAt).getTime() + cert.validDays * 86400000).toISOString() : '';
  const findings = (cert.findings || 'clinically healthy, free from clinical signs of infectious or contagious disease and external parasites, and fit for the intended journey').replace(/^(examined and )?found /i, '');
  return `<html><head><meta charset="utf-8"/><style>${certCss}</style></head><body>
  ${certHeader(clinic)}
  <div class="title">VETERINARY HEALTH CERTIFICATE</div>
  <div class="num">Certificate no. ${esc(cert.number)}${cert.purpose ? ` · Purpose: ${esc(cert.purpose)}` : ''}</div>
  ${certAnimal(p)}
  ${cert.destination || cert.travelDate || cert.transport ? `<h2>Journey</h2><table class="grid">
    <tr><td><b>Destination:</b> ${esc(cert.destination || '—')}</td><td><b>Date of travel:</b> ${esc(fmt(cert.travelDate) || '—')}</td></tr>
    ${cert.transport ? `<tr><td colspan="2"><b>Means of transport:</b> ${esc(cert.transport)}</td></tr>` : ''}</table>` : ''}
  <h2>Rabies vaccination</h2>${rabies.length ? vxTable(rabies.slice(0, 2)) : '<div class="muted">No rabies vaccination on record.</div>'}
  ${vx.length > rabies.length ? `<h2>Other vaccinations</h2>${vxTable(vx.filter((v) => !rabies.includes(v)).slice(0, 6))}` : ''}
  ${parasite.length ? `<h2>Parasite treatment</h2><table><tr><th>Date</th><th>Product</th></tr>${parasite.map((v) =>
    `<tr><td>${esc(fmt(v.dateGiven))}</td><td>${esc(v.vaccineName)}</td></tr>`).join('')}</table>` : ''}
  <div class="stmt">I certify that on ${esc(fmt(cert.issuedAt))} I examined the animal described above and found it ${esc(findings)}.</div>
  ${cert.notes ? para('Remarks', cert.notes) : ''}
  ${validTo ? `<p><b>Valid until:</b> ${esc(fmt(validTo))} (${esc(cert.validDays)} days from examination)</p>` : ''}
  ${certSign(clinic, cert)}
  <div class="foot">Issued by the clinic named above. For international travel, the destination country and the national veterinary authority may require their own official certificate or endorsement.</div>
  </body></html>`;
}

// ── Estimates & consent forms ────────────────────────────────────────────────
export interface EstimateDoc {
  _id: string; number: string; title?: string; lines: { name: string; unitPrice: number; quantity: number }[];
  discount?: number; total: number; variancePct?: number; validDays?: number; notes?: string; status: string;
  approvedAt?: string; approvedByOwnerName?: string; signatureSvg?: string; witnessName?: string; createdAt: string; createdByName?: string;
}
export interface ConsentDoc {
  _id: string; number: string; kind: string; title: string; procedure?: string; body: string; estimateText?: string;
  ownerName: string; ownerPhone?: string; signatureSvg: string; signedAt: string; witnessName?: string;
}
const sigSvg = (d?: string) => (d && /^[MLQCZmlqcz0-9.,\s-]+$/.test(d)
  ? `<svg viewBox="0 0 320 140" width="220" height="96" xmlns="http://www.w3.org/2000/svg"><path d="${d}" stroke="#111827" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  : '');
const amt = (n: number, _cur?: string) => money(Number(n || 0));

export function estimateHtml(p: CertPatient, e: EstimateDoc, clinic?: Clinic | null): string {
  const currency = '';
  const sub = e.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const upTo = e.variancePct ? e.total * (1 + e.variancePct / 100) : 0;
  const validTo = new Date(new Date(e.createdAt).getTime() + (e.validDays || 14) * 86400000).toISOString();
  return `<html><head><meta charset="utf-8"/><style>${certCss}</style></head><body>
  ${certHeader(clinic)}
  <div class="title">TREATMENT ESTIMATE</div>
  <div class="num">${esc(e.number)} · ${esc(fmt(e.createdAt))}${e.title ? ` · ${esc(e.title)}` : ''}</div>
  <table class="grid"><tr><td><b>Patient:</b> ${esc(p.name)} (${esc([p.species, p.breed].filter(Boolean).join(' / '))})</td><td><b>Owner:</b> ${esc(p.client?.name || '')}${p.client?.phone ? ` · ${esc(p.client.phone)}` : ''}</td></tr></table>
  <h2>Items</h2><table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr>
  ${e.lines.map((l) => `<tr><td>${esc(l.name)}</td><td>${esc(l.quantity)}</td><td>${esc(amt(l.unitPrice, currency))}</td><td>${esc(amt(l.unitPrice * l.quantity, currency))}</td></tr>`).join('')}
  <tr><td colspan="3" style="text-align:right">Subtotal</td><td>${esc(amt(sub, currency))}</td></tr>
  ${e.discount ? `<tr><td colspan="3" style="text-align:right">Discount</td><td>-${esc(amt(e.discount, currency))}</td></tr>` : ''}
  <tr><td colspan="3" style="text-align:right"><b>Estimated total</b></td><td><b>${esc(amt(e.total, currency))}</b></td></tr></table>
  ${upTo ? `<p>The final bill may be up to <b>${esc(e.variancePct)}%</b> more (up to <b>${esc(amt(upTo, currency))}</b>) if the treatment needs to change. We will tell you before going above this.</p>` : ''}
  <p class="muted">This estimate is valid until ${esc(fmt(validTo))}. It is not a bill.</p>
  ${e.notes ? para('Notes', e.notes) : ''}
  ${e.status === 'approved' || e.status === 'billed' ? `<div class="stmt">I have read this estimate and agree to the treatment and costs above.</div>
  <div class="sign"><div>${sigSvg(e.signatureSvg)}<div class="line">${esc(e.approvedByOwnerName || '')} (owner) · ${esc(fmt(e.approvedAt))}</div></div>
  <div><div class="line">Witness: ${esc(e.witnessName || '')}</div></div></div>` : `<div class="sign"><div class="line">Owner's signature</div><div class="line">Date</div></div>`}
  </body></html>`;
}

export function consentHtml(p: CertPatient, c: ConsentDoc, clinic?: Clinic | null): string {
  return `<html><head><meta charset="utf-8"/><style>${certCss}</style></head><body>
  ${certHeader(clinic)}
  <div class="title">${esc(c.title.toUpperCase())}</div>
  <div class="num">Consent form ${esc(c.number)} · signed ${esc(fmt(c.signedAt))}</div>
  ${certAnimal(p)}
  ${c.procedure ? `<h2>Procedure</h2><div>${esc(c.procedure)}</div>` : ''}
  ${c.estimateText ? `<p><b>Estimate:</b> ${esc(c.estimateText)}</p>` : ''}
  <h2>Consent</h2><div>${esc(c.body).replace(/\n/g, '<br/>')}</div>
  <div class="sign"><div>${sigSvg(c.signatureSvg)}<div class="line">${esc(c.ownerName)} (owner / agent)${c.ownerPhone ? ` · ${esc(c.ownerPhone)}` : ''}<br/>${esc(new Date(c.signedAt).toLocaleString('en-GB'))}</div></div>
  <div><div class="line">Witness: ${esc(c.witnessName || '')}${clinic?.vcnNumber ? `<br/>VCN No: ${esc(clinic.vcnNumber)}` : ''}</div></div></div>
  </body></html>`;
}
