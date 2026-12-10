/**
 * clinicalSafety.ts — simple, well-known safety checks shown while a vet
 * writes a prescription. These are reminders, not a full drug-interaction
 * database: the vet's judgement always decides. Kept deliberately short so
 * every warning shown is one a vet would agree with.
 */
import { NORMAL_VITALS, SPECIES_ALIASES } from '../constants/clinicalOptions';

export interface RxLine { drug?: string; withdrawalMeatDays?: string | number; withdrawalMilkDays?: string | number; withdrawalEggDays?: string | number }

const has = (drug: string | undefined, words: string[]) =>
  !!drug && words.some((w) => drug.toLowerCase().includes(w));

const MACROCYCLIC = ['ivermectin', 'milbemycin', 'moxidectin', 'selamectin', 'doramectin'];
const NSAIDS = ['meloxicam', 'carprofen', 'ketoprofen', 'flunixin', 'firocoxib', 'robenacoxib', 'aspirin', 'phenylbutazone', 'tolfenamic',
  'diclofenac', 'dolo-neurobion', 'dolo neurobion', 'ibuprofen', 'naproxen', 'piroxicam', 'indomethacin', 'aceclofenac', 'nimesulide', 'mefenamic', 'ketorolac'];
// Human NSAIDs with a narrow safety margin in dogs and cats (stomach ulcers, kidney injury).
const HUMAN_NSAIDS = ['diclofenac', 'dolo-neurobion', 'dolo neurobion', 'ibuprofen', 'naproxen', 'indomethacin', 'aceclofenac', 'nimesulide', 'mefenamic', 'ketorolac'];
const STEROIDS = ['dexamethasone', 'prednisolone', 'methylprednisolone', 'triamcinolone', 'betamethasone', 'hydrocortisone'];
// Breeds where the MDR1 (ABCB1) mutation is reported — macrocyclic lactones at
// high doses can cause severe neurotoxicity.
const MDR1_BREEDS = ['collie', 'australian shepherd', 'shetland', 'old english sheepdog', 'german shepherd', 'border collie',
  'whippet', 'silken windhound', 'mcnab', 'english shepherd'];
export const FOOD_ANIMALS = ['Cattle', 'Goat', 'Sheep', 'Pig', 'Chicken', 'Turkey', 'Duck', 'Goose', 'Guinea Fowl', 'Quail',
  'Fish (Aquaculture)', 'Buffalo', 'Camel', 'Rabbit', 'Grasscutter (Cane Rat)', 'Snail', 'Bee (Hive)'];

const canon = (species?: string) => (species ? SPECIES_ALIASES[species] || species : '');

export function prescriptionWarnings(lines: RxLine[], species?: string, breed?: string, allergies?: string): string[] {
  const out: string[] = [];
  const sp = canon(species);
  const b = (breed || '').toLowerCase();
  const drugs = lines.map((l) => l.drug).filter(Boolean) as string[];

  if (drugs.some((d) => has(d, MACROCYCLIC)) && sp === 'Dog' && MDR1_BREEDS.some((x) => b.includes(x))) {
    out.push(`MDR1 risk: ${breed} is a breed where the MDR1 gene mutation is reported. Ivermectin-type drugs at high (mange/parasite) doses can cause serious neurotoxicity — use with caution.`);
  }
  const nsaids = drugs.filter((d) => has(d, NSAIDS));
  if (nsaids.length && drugs.some((d) => has(d, STEROIDS))) {
    out.push('NSAID + steroid together increases the risk of stomach ulcers and kidney injury.');
  }
  if (nsaids.length > 1) out.push('More than one NSAID prescribed — combining NSAIDs is usually avoided.');
  if (sp === 'Dog' || sp === 'Cat') {
    const human = drugs.filter((d) => has(d, HUMAN_NSAIDS));
    if (human.length) out.push(`${human.join(', ')}: human NSAID with a narrow safety margin in ${sp === 'Dog' ? 'dogs' : 'cats'} (stomach ulcers, kidney injury). A veterinary NSAID such as meloxicam is safer.`);
  }
  if (sp === 'Dog' && drugs.some((d) => has(d, ['paracetamol', 'acetaminophen']))) out.push('Paracetamol: check the dose carefully in dogs — overdose damages the liver.');
  if (sp === 'Cat') {
    if (drugs.some((d) => has(d, ['paracetamol', 'acetaminophen']))) out.push('Paracetamol is toxic to cats — do not use.');
    if (drugs.some((d) => has(d, ['permethrin']))) out.push('Permethrin is toxic to cats.');
  }
  if (allergies) {
    const a = allergies.toLowerCase();
    drugs.forEach((d) => { if (a.includes(d.toLowerCase().split(/[\s-]/)[0])) out.push(`Allergy alert: the patient's record lists "${allergies}" and ${d} was prescribed.`); });
  }
  if (FOOD_ANIMALS.includes(sp)) {
    const missing = lines.filter((l) => l.drug && !l.withdrawalMeatDays && !l.withdrawalMilkDays && !l.withdrawalEggDays).map((l) => l.drug);
    if (missing.length) out.push(`Food animal: enter the withdrawal period (meat/milk/eggs) from the product label for ${missing.join(', ')}.`);
  }
  return out;
}

/** "high" / "low" / null against the typical adult range for the species. */
export function vitalFlag(species: string | undefined, key: 'temp' | 'hr' | 'rr', value: string): 'high' | 'low' | null {
  const ref = NORMAL_VITALS[canon(species)];
  const v = parseFloat(String(value).replace(',', '.'));
  if (!ref || !Number.isFinite(v)) return null;
  const m = ref[key].match(/([\d.]+)–([\d.]+)/);
  if (!m) return null;
  const [lo, hi] = [parseFloat(m[1]), parseFloat(m[2])];
  return v > hi ? 'high' : v < lo ? 'low' : null;
}

// ── Dose-range check ─────────────────────────────────────────────────────────
// Usual per-dose ranges in mg/kg from standard veterinary formularies. A vet
// may go outside them on purpose (loading doses, special cases), so this only
// flags and explains — it never blocks. Unknown drug/species pairs show nothing.
type Range = [number, number, string?];
const SMALL = ['Dog', 'Cat'];
const RUM = ['Cattle', 'Sheep', 'Goat'];
const both = (r: Range) => ({ Dog: r, Cat: r });
const rum = (r: Range) => ({ Cattle: r, Sheep: r, Goat: r });
// Order matters: the first entry whose word appears in the drug name is used
// (amoxicillin-clavulanate before amoxicillin, methylprednisolone before prednisolone).
const DOSE_RANGES: [string[], Record<string, Range>][] = [
  [['clavulan', 'augmentin'], both([12.5, 25])],
  [['amoxicillin', 'amoxycillin'], { ...both([10, 22]), ...rum([7, 15]), Pig: [7, 15] }],
  [['cefalexin', 'cephalexin'], both([15, 30])],
  [['doxycycline'], both([5, 10])],
  [['enrofloxacin', 'baytril'], { Dog: [5, 20], Cat: [5, 5, 'Higher doses can cause blindness in cats.'], ...rum([2.5, 12.5]) }],
  [['marbofloxacin'], { ...both([2, 5.5]), Cattle: [2, 8] }],
  [['metronidazole'], both([10, 25])],
  [['clindamycin'], both([5, 12.5])],
  [['trimethoprim', 'sulfa-tmp', 'septrin', 'co-trimoxazole'], both([15, 30])],
  [['sulfadimidine'], rum([100, 200])],
  [['gentamicin'], { Dog: [5, 9, 'Kidney damage risk: keep the course short and the animal well hydrated.'], Cat: [5, 8, 'Kidney damage risk: keep the course short and the animal well hydrated.'] }],
  [['oxytetracycline'], { ...rum([5, 20]), Pig: [5, 20] }],
  [['florfenicol'], rum([20, 40])],
  [['ivermectin'], { ...rum([0.2, 0.4]), Pig: [0.3, 0.3] }],
  [['albendazole'], { Cattle: [7.5, 10], Sheep: [5, 10], Goat: [5, 10] }],
  [['fenbendazole'], { ...both([50, 50]), ...rum([5, 10]) }],
  [['praziquantel'], both([5, 10])],
  [['levamisole'], rum([7.5, 8, 'Narrow safety margin: weigh the animal.'])],
  [['meloxicam'], { Dog: [0.1, 0.2], Cat: [0.05, 0.3, 'Cats: 0.3 mg/kg is a single injection only; daily doses are 0.05.'], ...rum([0.5, 0.5]), Pig: [0.4, 0.4] }],
  [['carprofen'], { Dog: [2, 4.4], Cattle: [1.4, 1.4] }],
  [['ketoprofen'], { ...both([1, 2]), Cattle: [3, 3] }],
  [['flunixin'], { Dog: [0.25, 1.1, 'Dogs: short courses only.'], ...rum([1.1, 2.2]), Pig: [2.2, 2.2] }],
  [['firocoxib'], { Dog: [5, 5] }],
  [['robenacoxib'], { Dog: [1, 2], Cat: [1, 2.4] }],
  [['methylprednisolone'], {}],
  [['prednisolone', 'prednisone'], { Dog: [0.25, 2.2], Cat: [0.5, 4] }],
  [['dexamethasone'], both([0.05, 1])],
  [['tramadol'], { Dog: [2, 5], Cat: [1, 4] }],
  [['buprenorphine'], both([0.005, 0.03])],
  [['butorphanol'], both([0.1, 0.4])],
  [['gabapentin'], { Dog: [5, 30], Cat: [5, 25] }],
  [['diazepam'], both([0.2, 2])],
  [['phenobarbital', 'phenobarbitone'], both([1, 5])],
  [['levetiracetam'], both([20, 60])],
  [['furosemide', 'frusemide', 'lasix'], { Dog: [1, 4], Cat: [0.5, 2] }],
  [['enalapril'], both([0.25, 0.5])],
  [['pimobendan'], { Dog: [0.2, 0.3] }],
  [['metoclopramide'], both([0.2, 0.5])],
  [['maropitant', 'cerenia'], { Dog: [1, 2, 'Motion sickness dose is 8 mg/kg.'], Cat: [1, 1] }],
  [['omeprazole'], both([0.5, 1.5])],
  [['diphenhydramine'], both([1, 4])],
  [['acepromazine'], both([0.01, 0.1])],
  [['medetomidine'], { Dog: [0.005, 0.04], Cat: [0.01, 0.08] }],
  [['xylazine'], { ...both([0.5, 1.1]), Cattle: [0.05, 0.3, 'Cattle are very sensitive to xylazine.'], Sheep: [0.05, 0.2, 'Sheep and goats are very sensitive to xylazine.'], Goat: [0.05, 0.2, 'Sheep and goats are very sensitive to xylazine.'] }],
  [['ketamine'], { Dog: [2, 10], Cat: [2, 15] }],
  [['propofol'], { Dog: [2, 6], Cat: [2, 8] }],
  [['atropine'], both([0.02, 0.04, 'Organophosphate poisoning needs 0.2–0.5 mg/kg.'])],
  [['ketoconazole'], both([5, 10])],
  [['itraconazole'], both([5, 10])],
  [['griseofulvin'], both([25, 50])],
  [['toltrazuril', 'baycox'], { ...rum([15, 20]), Pig: [20, 20] }],
  [['diminazene', 'berenil'], { Dog: [3.5, 3.5, 'Dogs: overdose or repeat doses can cause fatal brain damage.'], ...rum([3.5, 7]) }],
  [['imidocarb'], { Dog: [5, 6.6], Cattle: [1.2, 3] }],
  [['isometamidium'], { Cattle: [0.25, 1] }],
  [['vitamin k'], both([2.5, 5])],
  [['paracetamol', 'acetaminophen'], { Dog: [10, 15] }],
];

export interface DoseCheck { range: string; flag: 'high' | 'low' | null; note?: string }

/** Usual range for this drug and species, and whether the dose is outside it (beyond ±10%). */
export function doseCheck(drug: string | undefined, species: string | undefined, doseMgPerKg: string | number | undefined): DoseCheck | null {
  const d = (drug || '').toLowerCase();
  if (!d) return null;
  const sp = canon(species);
  const entry = DOSE_RANGES.find(([words]) => words.some((w) => d.includes(w)));
  const r = entry?.[1][sp];
  if (!r) return null;
  const [lo, hi, note] = r;
  const fmtN = (x: number) => String(+x.toFixed(3));
  const range = lo === hi ? `${fmtN(lo)} mg/kg` : `${fmtN(lo)}–${fmtN(hi)} mg/kg`;
  const v = parseFloat(String(doseMgPerKg ?? '').replace(',', '.'));
  const flag = !Number.isFinite(v) || v <= 0 ? null : v > hi * 1.1 ? 'high' : v < lo * 0.9 ? 'low' : null;
  return { range, flag, note };
}
export const DOSE_CHECK_SPECIES = [...SMALL, ...RUM, 'Pig'];
