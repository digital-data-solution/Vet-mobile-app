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
