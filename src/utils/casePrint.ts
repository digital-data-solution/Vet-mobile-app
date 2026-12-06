/**
 * casePrint.ts — the documents a vet hands to an owner after a visit:
 *   • Case summary (history, vitals, exam, diagnosis, treatment, plan)
 *   • Prescription (drugs, dose, how to give, withdrawal periods)
 * Each comes as branded HTML (→ print / PDF via utils/print) and as plain
 * text for WhatsApp, which is how most Nigerian owners receive things.
 */
import { esc } from './print';

export interface Clinic { name?: string; vetName?: string; address?: string; phone?: string; email?: string; vcnNumber?: string; logoUrl?: string | null; signatureUrl?: string | null }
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
    <td>${esc(r.durationDays ?? '')}${r.quantity ? `<br/><span class="muted">Qty: ${esc(r.quantity)}</span>` : ''}</td>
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
