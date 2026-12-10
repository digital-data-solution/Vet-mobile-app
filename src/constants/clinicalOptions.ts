/**
 * clinicalOptions.ts — broad predefined option lists so staff pick from a
 * dropdown instead of typing. Every list is intentionally wide and ends with
 * "Other" so a clinic can still enter something bespoke. Shared across the
 * clinical/practice forms. Keep these lists broad — the clinic uses only what
 * applies to them.
 */

// ── Species (very broad: companion, exotic, farm, poultry, aquatic, wildlife) ──
// Grouped in the order a Nigerian practice meets them most; "Other" at the end.
export const SPECIES = [
  // Companion
  'Dog', 'Cat', 'Rabbit', 'Guinea Pig', 'Hamster', 'Gerbil', 'Rat', 'Mouse', 'Ferret', 'Chinchilla', 'Hedgehog', 'Sugar Glider',
  // Farm / livestock
  'Cattle', 'Goat', 'Sheep', 'Pig', 'Horse', 'Donkey', 'Mule', 'Camel', 'Buffalo', 'Alpaca / Llama', 'Grasscutter (Cane Rat)', 'Deer',
  // Poultry & birds
  'Chicken', 'Turkey', 'Duck', 'Goose', 'Guinea Fowl', 'Quail', 'Pigeon', 'Ostrich', 'Peafowl',
  'Parrot', 'Budgie', 'Cockatiel', 'Lovebird', 'Canary', 'Finch', 'Falcon / Hawk', 'Owl',
  // Reptiles & amphibians
  'Snake', 'Lizard', 'Gecko', 'Iguana', 'Chameleon', 'Bearded Dragon', 'Tortoise', 'Turtle', 'Frog / Toad',
  // Aquatic & invertebrates
  'Fish (Aquaculture)', 'Fish (Ornamental)', 'Snail', 'Bee (Hive)',
  // Wildlife / zoo
  'Monkey / Primate', 'Antelope', 'Wild Cat', 'Wildlife (Other)',
  'Other',
];

// Older records/forms used these names — map them so breed lists still show.
export const SPECIES_ALIASES: Record<string, string> = {
  Cow: 'Cattle', Bull: 'Cattle', Fish: 'Fish (Aquaculture)', Frog: 'Frog / Toad', Monkey: 'Monkey / Primate',
  Falcon: 'Falcon / Hawk', Hawk: 'Falcon / Hawk', 'Bee (hive)': 'Bee (Hive)',
};

const L = 'Mixed / Local';

// ── Breeds per species. Every list starts with the local/mixed option and ends
// with "Other" so the vet can always type something we didn't list. ─────────
export const BREEDS: Record<string, string[]> = {
  Dog: [L, 'Nigerian Local (Ekuke)', 'Afghan Hound', 'Akita', 'Alaskan Malamute', 'Australian Shepherd', 'American Bully', 'American Pit Bull Terrier',
    'American Staffordshire Terrier', 'Basenji', 'Basset Hound', 'Beagle', 'Belgian Malinois', 'Bernese Mountain Dog', 'Bichon Frise',
    'Bloodhound', 'Boerboel', 'Border Collie', 'Boston Terrier', 'Boxer', 'Bull Mastiff', 'Bull Terrier', 'Bulldog (English)',
    'Cane Corso', 'Caucasian Shepherd', 'Cavalier King Charles Spaniel', 'Chihuahua', 'Chow Chow', 'Cocker Spaniel', 'Collie (Rough / Smooth)', 'Dachshund',
    'Dalmatian', 'Doberman', 'Dogo Argentino', 'French Bulldog', 'German Shepherd', 'Golden Retriever', 'Great Dane',
    'Jack Russell Terrier', 'Labrador Retriever', 'Lhasa Apso', 'Maltese', 'Mastiff', 'Miniature Pinscher', 'Neapolitan Mastiff',
    'Pekingese', 'Pomeranian', 'Poodle (Toy)', 'Poodle (Miniature)', 'Poodle (Standard)', 'Pug', 'Rhodesian Ridgeback', 'Rottweiler',
    'Old English Sheepdog', 'Saint Bernard', 'Samoyed', 'Schnauzer', 'Shar Pei', 'Shetland Sheepdog', 'Shih Tzu', 'Siberian Husky', 'Staffordshire Bull Terrier', 'Tibetan Mastiff',
    'Weimaraner', 'West Highland White Terrier', 'Yorkshire Terrier', 'Cross-breed (specify)', 'Other'],
  Cat: [L, 'Domestic Shorthair', 'Domestic Longhair', 'Abyssinian', 'American Shorthair', 'Bengal', 'Birman', 'British Shorthair',
    'Burmese', 'Devon Rex', 'Exotic Shorthair', 'Himalayan', 'Maine Coon', 'Norwegian Forest', 'Persian', 'Ragdoll', 'Russian Blue',
    'Scottish Fold', 'Siamese', 'Sphynx', 'Turkish Angora', 'Other'],
  Rabbit: [L, 'New Zealand White', 'Californian', 'Chinchilla', 'Dutch', 'Flemish Giant', 'Rex', 'Lionhead', 'Holland Lop',
    'Mini Lop', 'Netherland Dwarf', 'Angora', 'Other'],
  'Guinea Pig': [L, 'American', 'Abyssinian', 'Peruvian', 'Teddy', 'Skinny Pig', 'Other'],
  Hamster: ['Syrian', 'Dwarf Campbell', 'Winter White', 'Roborovski', 'Chinese', 'Other'],
  Gerbil: ['Mongolian', 'Other'],
  Rat: ['Fancy', 'Dumbo', 'Rex', 'Other'],
  Mouse: ['Fancy', 'Laboratory', 'Other'],
  Ferret: ['Standard', 'Angora', 'Other'],
  Chinchilla: ['Standard Grey', 'Coloured', 'Other'],
  Hedgehog: ['African Pygmy', 'Other'],
  'Sugar Glider': ['Standard', 'Other'],

  Cattle: [L, 'White Fulani (Bunaji)', 'Sokoto Gudali', 'Red Bororo (Rahaji)', 'N’Dama', 'Muturu', 'Keteku', 'Kuri', 'Azawak',
    'Adamawa Gudali', 'Holstein Friesian', 'Jersey', 'Guernsey', 'Brown Swiss', 'Simmental', 'Brahman', 'Angus', 'Hereford',
    'Charolais', 'Limousin', 'Boran', 'Ankole', 'Friesian × Bunaji (cross)', 'Other'],
  Goat: [L, 'West African Dwarf', 'Red Sokoto (Maradi)', 'Sahel (Desert)', 'Kano Brown', 'Boer', 'Kalahari Red', 'Saanen',
    'Anglo-Nubian', 'Alpine', 'Toggenburg', 'LaMancha', 'Kiko', 'Savanna', 'Pygmy', 'Angora', 'Other'],
  Sheep: [L, 'West African Dwarf (Djallonke)', 'Yankasa', 'Balami', 'Uda', 'Ara-Ara', 'Dorper', 'Merino', 'Suffolk',
    'Blackhead Persian', 'Damara', 'Texel', 'Katahdin', 'Other'],
  Pig: [L, 'Large White (Yorkshire)', 'Landrace', 'Duroc', 'Hampshire', 'Pietrain', 'Berkshire', 'Camborough (hybrid)',
    'PIC (hybrid)', 'Ashanti Black', 'Vietnamese Pot-bellied', 'Other'],
  Horse: [L, 'Arabian', 'Barb', 'Dongola', 'Thoroughbred', 'Polo Pony', 'Quarter Horse', 'Warmblood', 'Appaloosa', 'Friesian',
    'Shetland Pony', 'Other'],
  Donkey: [L, 'Standard', 'Miniature', 'Other'],
  Mule: ['Standard', 'Other'],
  Camel: ['Dromedary (One-hump)', 'Bactrian (Two-hump)', 'Other'],
  Buffalo: ['Water Buffalo', 'African Buffalo', 'Other'],
  'Alpaca / Llama': ['Alpaca (Huacaya)', 'Alpaca (Suri)', 'Llama', 'Other'],
  'Grasscutter (Cane Rat)': ['Greater Cane Rat', 'Lesser Cane Rat', 'Other'],
  Deer: ['Red Deer', 'Fallow Deer', 'Other'],

  Chicken: ['Broiler (Cobb)', 'Broiler (Ross)', 'Broiler (Arbor Acres)', 'Broiler (other)', 'Layer (Isa Brown)',
    'Layer (Lohmann Brown)', 'Layer (Hy-Line)', 'Layer (Bovans)', 'Layer (other)', 'Cockerel', 'Noiler', 'FUNAAB Alpha', 'Kuroiler',
    'Sasso', 'Local / Free-range', 'Rhode Island Red', 'Plymouth Rock', 'Leghorn', 'Brahma', 'Silkie', 'Bantam', 'Other'],
  Turkey: [L, 'Broad Breasted White', 'Broad Breasted Bronze', 'Black (Norfolk)', 'Other'],
  Duck: [L, 'Muscovy', 'Pekin', 'Khaki Campbell', 'Indian Runner', 'Mallard', 'Other'],
  Goose: [L, 'Toulouse', 'Embden', 'Chinese', 'African', 'Other'],
  'Guinea Fowl': [L, 'Pearl', 'Lavender', 'White', 'Other'],
  Quail: ['Japanese (Coturnix)', 'Bobwhite', 'Other'],
  Pigeon: [L, 'Homing / Racing', 'Fantail', 'King', 'Other'],
  Ostrich: ['African Black', 'Red-necked', 'Blue-necked', 'Other'],
  Peafowl: ['Indian Blue', 'Green', 'White', 'Other'],
  Parrot: ['African Grey', 'Macaw (Blue-and-gold)', 'Macaw (Scarlet)', 'Amazon', 'Cockatoo', 'Eclectus', 'Conure', 'Senegal Parrot', 'Other'],
  Budgie: ['Standard', 'English', 'Other'],
  Cockatiel: ['Normal Grey', 'Lutino', 'Pied', 'Other'],
  Lovebird: ['Peach-faced', 'Fischer’s', 'Masked', 'Other'],
  Canary: ['Song', 'Colour', 'Type', 'Other'],
  Finch: ['Zebra Finch', 'Society Finch', 'Gouldian', 'Other'],
  'Falcon / Hawk': ['Falcon', 'Hawk', 'Eagle', 'Kite', 'Other'],
  Owl: ['Barn Owl', 'Eagle Owl', 'Other'],

  Snake: ['Ball Python (Royal)', 'Corn Snake', 'Boa Constrictor', 'King Snake', 'Rock Python', 'Other'],
  Lizard: ['Agama', 'Monitor', 'Skink', 'Other'],
  Gecko: ['Leopard Gecko', 'Crested Gecko', 'Tokay', 'Other'],
  Iguana: ['Green Iguana', 'Other'],
  Chameleon: ['Veiled', 'Panther', 'Senegal', 'Other'],
  'Bearded Dragon': ['Standard', 'Other'],
  Tortoise: ['African Spurred (Sulcata)', 'Leopard', 'Hingeback', 'Hermann’s', 'Other'],
  Turtle: ['Red-eared Slider', 'Other'],
  'Frog / Toad': ['African Clawed Frog', 'Other'],

  'Fish (Aquaculture)': ['African Catfish (Clarias)', 'Heterobranchus', 'Hybrid Catfish (Heteroclarias)', 'Nile Tilapia',
    'Common Carp', 'Other'],
  'Fish (Ornamental)': ['Goldfish', 'Koi', 'Guppy', 'Betta', 'Angelfish', 'Cichlid', 'Arowana', 'Other'],
  Snail: ['African Giant Land Snail (Achatina achatina)', 'Achatina fulica', 'Archachatina marginata', 'Other'],
  'Bee (Hive)': ['African Honey Bee', 'Stingless Bee', 'Other'],

  'Monkey / Primate': ['Mona Monkey', 'Patas Monkey', 'Baboon', 'Chimpanzee', 'Other'],
  Antelope: ['Duiker', 'Bushbuck', 'Kob', 'Other'],
  'Wild Cat': ['Serval', 'Civet', 'Lion', 'Other'],
  'Wildlife (Other)': ['Other'],
  Other: ['Other'],
};

/** Breed list for a species (handles older names; never empty). */
export function breedsFor(species?: string): string[] {
  if (!species) return [L, 'Other'];
  const key = SPECIES_ALIASES[species] || species;
  return BREEDS[key] || [L, 'Other'];
}

// Farm records are often a whole flock/herd/pond, not one animal.
export const GROUP_SPECIES = ['Chicken', 'Turkey', 'Duck', 'Goose', 'Guinea Fowl', 'Quail', 'Pigeon', 'Fish (Aquaculture)',
  'Snail', 'Bee (Hive)', 'Grasscutter (Cane Rat)', 'Pig', 'Goat', 'Sheep', 'Cattle', 'Rabbit'];

// ── Sex ──────────────────────────────────────────────────────────────────────
export const SEX = ['Male', 'Female', 'Male (neutered)', 'Female (spayed)', 'Unknown'];

// ── Broad clinical procedure categories (imaging → end-of-life → other) ──────
export const PROCEDURE_CATEGORIES = [
  // Imaging & diagnostics
  'X-ray / Radiology', 'Ultrasound / Scan', 'CT Scan', 'MRI', 'Endoscopy', 'ECG / Cardiology', 'Blood Pressure',
  // Dental
  'Dental — Scaling', 'Dental — Extraction', 'Dental — Check',
  // Preventive
  'Deworming', 'Parasite / Flea / Tick Control', 'Microchipping', 'Health Certificate', 'Travel / Export Certificate', 'Nutrition / Diet Consult',
  // Common procedures
  'Wound Care / Dressing', 'Bandage / Cast / Splint', 'Ear Cleaning', 'Anal Gland Expression', 'Nail Trim (medical)', 'Injection / IM', 'IV Fluid Therapy', 'Blood Transfusion', 'Catheterization', 'Biopsy', 'Abscess Drainage', 'Suturing',
  // Therapy & rehab
  'Physiotherapy / Rehab', 'Hydrotherapy', 'Acupuncture',
  // Reproduction
  'Pregnancy Check', 'Artificial Insemination', 'Whelping / Kidding / Calving Assistance', 'Semen Collection',
  // Consults & visits
  'Consultation / Examination', 'Emergency / Triage', 'Teleconsult / Video', 'Home Visit', 'Farm Visit', 'Behaviour Consult', 'Second Opinion / Referral',
  // End of life
  'Euthanasia', 'Cremation / Disposal', 'Post-mortem / Necropsy',
  'Other',
];

// ── Surgery types (broad) ────────────────────────────────────────────────────
export const SURGERY_TYPES = [
  'Spay (OVH)', 'Neuter / Castration', 'Caesarean Section', 'Cystotomy (bladder stones)', 'Enterotomy / Foreign Body',
  'Mass / Tumour Removal', 'Amputation', 'Fracture Repair / Orthopaedic', 'Wound Repair / Laceration', 'Hernia Repair',
  'Dental Surgery', 'Eye Surgery / Enucleation', 'Ear (Aural) Surgery', 'Pyometra Surgery', 'Exploratory Laparotomy',
  'Skin Graft', 'Dewclaw Removal', 'Cherry Eye Repair', 'Other',
];

// Surgery categories → procedures (the category is saved with the record)
export const SURGERY_CATEGORIES: Record<string, string[]> = {
  'Sterilisation': ['Spay (OVH)', 'Ovariectomy', 'Neuter / Castration', 'Cryptorchid Castration', 'Vasectomy', 'Other'],
  'Soft tissue': ['Caesarean Section', 'Pyometra Surgery', 'Cystotomy (bladder stones)', 'Enterotomy / Foreign Body', 'Gastrotomy', 'Intestinal Resection & Anastomosis', 'Gastric Dilatation-Volvulus (GDV)', 'Exploratory Laparotomy', 'Splenectomy', 'Mass / Tumour Removal', 'Mastectomy', 'Hernia Repair', 'Wound Repair / Laceration', 'Abscess Drainage', 'Skin Graft', 'Anal Sac Removal', 'Urethrostomy', 'Other'],
  'Orthopaedic': ['Fracture Repair / Orthopaedic', 'Fracture Repair (pin / plate / wire)', 'Cruciate Ligament Repair', 'Patella Luxation Repair', 'Hip: Femoral Head Ostectomy (FHO)', 'Joint Luxation Reduction', 'Amputation', 'Tail Amputation', 'Dewclaw Removal', 'Other'],
  'Dental': ['Dental Surgery', 'Scale & Polish', 'Tooth Extraction', 'Oral Mass Removal', 'Jaw Fracture Repair', 'Other'],
  'Ophthalmic': ['Eye Surgery / Enucleation', 'Cherry Eye Repair', 'Entropion / Ectropion Correction', 'Third Eyelid Flap', 'Other'],
  'Ear': ['Ear (Aural) Surgery', 'Aural Haematoma Repair', 'Lateral Ear Canal Resection', 'Other'],
  'Livestock & poultry': ['Rumenotomy', 'Caesarean (ruminant)', 'Dehorning', 'Hoof Surgery', 'Castration (livestock)', 'Prolapse Repair', 'Caponisation', 'Other'],
  'Other': ['Other'],
};

export const ANAESTHESIA_TYPES = [
  'General (inhalant / isoflurane)', 'General (injectable)', 'Ketamine + Xylazine', 'Ketamine + Diazepam',
  'Propofol', 'Local / Regional', 'Sedation only', 'Epidural', 'None', 'Other',
];

export const SURGERY_OUTCOMES = ['Successful', 'Complication', 'Deceased', 'Ongoing / Recovering', 'Other'];

// ── Grooming services (broad) ────────────────────────────────────────────────
export const GROOMING_SERVICES = [
  'Bath & Brush', 'Full Groom', 'Haircut / Trim', 'De-shedding', 'Nail Trim', 'Ear Cleaning',
  'Teeth Brushing', 'Anal Gland Expression', 'Flea / Tick Bath', 'De-matting', 'Puppy / Kitten First Groom',
  'Show Groom', 'Hand Stripping', 'Paw / Pad Care', 'Full Spa Package', 'Other',
];

// ── Medication classes + common vet drugs (for treatment/dispensing dropdowns)
export const MEDICATION_CLASSES = [
  'Antibiotic', 'Antifungal', 'Antiviral', 'Antiparasitic (Dewormer)', 'Ectoparasiticide (Flea/Tick)',
  'Anti-inflammatory (NSAID)', 'Steroid / Corticosteroid', 'Analgesic / Painkiller', 'Anaesthetic', 'Sedative',
  'Vaccine', 'Antihistamine', 'Fluid / Electrolyte', 'Vitamin / Supplement', 'Hormone', 'Cardiac',
  'Gastrointestinal', 'Respiratory', 'Ophthalmic (Eye)', 'Dermatological (Skin)', 'Diuretic', 'Anticonvulsant', 'Other',
];

export const COMMON_MEDICATIONS = [
  'Amoxicillin', 'Amoxicillin-Clavulanate', 'Oxytetracycline', 'Enrofloxacin', 'Penicillin', 'Gentamicin',
  'Metronidazole', 'Sulfadimidine', 'Tylosin', 'Ceftriaxone', 'Doxycycline',
  'Ivermectin', 'Albendazole', 'Fenbendazole', 'Praziquantel', 'Pyrantel', 'Levamisole',
  'Meloxicam', 'Carprofen', 'Ketoprofen', 'Flunixin', 'Dexamethasone', 'Prednisolone',
  'Tramadol', 'Buprenorphine', 'Ketamine', 'Xylazine', 'Atropine', 'Diazepam',
  'Cefalexin', 'Clindamycin', 'Marbofloxacin', 'Trimethoprim-Sulfa', 'Florfenicol', 'Colistin', 'Neomycin',
  'Ketoconazole', 'Itraconazole', 'Griseofulvin', 'Clotrimazole', 'Miconazole', 'Toltrazuril', 'Amprolium', 'Diminazene',
  'Imidocarb', 'Isometamidium', 'Firocoxib', 'Robenacoxib', 'Paracetamol (dogs only — never cats)', 'Gabapentin',
  'Methylprednisolone', 'Chlorphenamine', 'Diphenhydramine', 'Furosemide', 'Enalapril', 'Pimobendan', 'Metoclopramide',
  'Maropitant', 'Omeprazole', 'Ranitidine', 'Sucralfate', 'Lactulose', 'Kaolin-Pectin', 'Phenobarbital', 'Levetiracetam',
  'Oxytocin', 'Prostaglandin (Cloprostenol)', 'Medroxyprogesterone', 'Acepromazine', 'Medetomidine', 'Butorphanol',
  'Lidocaine', 'Propofol', 'Lactated Ringer’s', 'Vitamin K1', 'Vitamin A, D3, E', 'Ear drops (combination)',
  'Multivitamin', 'Calcium Borogluconate', 'Iron Dextran', 'Vitamin B Complex', 'Dextrose', 'Normal Saline',
  'Other',
];

export const MEDICATION_ROUTES = ['Oral (PO)', 'Intramuscular (IM)', 'Intravenous (IV)', 'Subcutaneous (SC)', 'Topical', 'Eye (Ophthalmic)', 'Ear (Otic)', 'Intranasal', 'Rectal', 'Other'];

// ── Common vaccines (broad, multi-species) ───────────────────────────────────
export const VACCINES = [
  'Rabies', 'DHPPi (Dog)', 'DHPPiL (Dog + Lepto)', 'Parvovirus', 'Distemper', 'Kennel Cough (Bordetella)',
  'Feline Trichat (FVRCP)', 'FeLV (Feline Leukaemia)',
  'Newcastle Disease (Poultry)', 'Gumboro (IBD)', 'Fowl Pox', 'Marek’s Disease',
  'Infectious Bronchitis (Poultry)', 'Fowl Typhoid', 'Avian Influenza',
  'PPR (Small Ruminants)', 'CBPP (Cattle)', 'Anthrax', 'Blackleg', 'Brucellosis', 'Foot & Mouth Disease', 'Lumpy Skin Disease',
  'Haemorrhagic Septicaemia', 'Tetanus', 'Equine Influenza', 'Rabbit Haemorrhagic Disease (RHD)', 'Myxomatosis',
  'Leptospirosis', 'Canine Coronavirus', 'Other',
];

// ── Payment methods (POS) ────────────────────────────────────────────────────
export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card / POS' },
  { value: 'transfer', label: 'Bank Transfer' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'credit', label: 'Credit / Pay Later' },
];

// ── Sex ⇄ API fields (sex + neutered) ────────────────────────────────────────
export function sexLabel(sex?: string, neutered?: boolean): string {
  if (sex === 'male') return neutered ? 'Male (neutered)' : 'Male';
  if (sex === 'female') return neutered ? 'Female (spayed)' : 'Female';
  return 'Unknown';
}
export function sexFromLabel(label: string): { sex: 'male' | 'female' | 'unknown'; neutered: boolean } {
  if (label.startsWith('Male')) return { sex: 'male', neutered: label.includes('neutered') };
  if (label.startsWith('Female')) return { sex: 'female', neutered: label.includes('spayed') };
  return { sex: 'unknown', neutered: false };
}

// ── Physical exam ────────────────────────────────────────────────────────────
export const MUCOUS_MEMBRANES = ['Pink, moist (normal)', 'Pale', 'White', 'Congested / Injected', 'Cyanotic (blue)',
  'Icteric (yellow)', 'Brick red', 'Tacky / Dry', 'Petechiae', 'Other'];
export const HYDRATION = ['Normal (<5%)', 'Mild (5–6%)', 'Moderate (7–9%)', 'Severe (10–12%)', 'Shock (>12%)', 'Other'];
export const ATTITUDE = ['BAR (bright, alert, responsive)', 'QAR (quiet, alert, responsive)', 'Dull / Depressed', 'Obtunded',
  'Stuporous', 'Comatose', 'Anxious / Aggressive', 'Other'];
export const LYMPH_NODES = ['Normal', 'Enlarged — generalised', 'Enlarged — submandibular', 'Enlarged — prescapular',
  'Enlarged — popliteal', 'Enlarged — inguinal', 'Painful', 'Other'];
export const PULSE_QUALITY = ['Strong, synchronous', 'Weak', 'Bounding', 'Thready', 'Pulse deficits', 'Other'];

// Body systems for the system-by-system exam. Each gets Normal / Abnormal / Not examined + notes.
export const BODY_SYSTEMS = ['General appearance', 'Skin & coat', 'Eyes', 'Ears', 'Nose & throat', 'Mouth & teeth',
  'Lymph nodes', 'Cardiovascular', 'Respiratory', 'Abdomen / GIT', 'Urogenital', 'Reproductive', 'Mammary / Udder',
  'Musculoskeletal', 'Neurological', 'Feet / Hooves', 'Feathers / Comb / Wattle', 'Rumen'];
// Shown by default — the rest can be added with "+ More systems".
export const DEFAULT_SYSTEMS = ['General appearance', 'Skin & coat', 'Eyes', 'Ears', 'Mouth & teeth', 'Cardiovascular',
  'Respiratory', 'Abdomen / GIT', 'Musculoskeletal', 'Neurological'];

// Typical adult resting ranges — a hint beside the vitals, NOT a diagnosis.
// Young, stressed or exercised animals may differ; ranges vary between texts.
export const NORMAL_VITALS: Record<string, { temp: string; hr: string; rr: string }> = {
  Dog:     { temp: '38.3–39.2 °C', hr: '60–140 /min', rr: '10–30 /min' },
  Cat:     { temp: '38.1–39.2 °C', hr: '140–220 /min', rr: '20–30 /min' },
  Cattle:  { temp: '38.0–39.3 °C', hr: '48–84 /min', rr: '26–50 /min' },
  Goat:    { temp: '38.5–39.7 °C', hr: '70–90 /min', rr: '15–30 /min' },
  Sheep:   { temp: '38.3–39.9 °C', hr: '70–80 /min', rr: '16–34 /min' },
  Pig:     { temp: '38.7–39.8 °C', hr: '70–120 /min', rr: '32–58 /min' },
  Horse:   { temp: '37.2–38.3 °C', hr: '28–44 /min', rr: '10–24 /min' },
  Rabbit:  { temp: '38.5–40.0 °C', hr: '180–300 /min', rr: '30–60 /min' },
  Chicken: { temp: '40.6–43.0 °C', hr: '250–300 /min', rr: '12–37 /min' },
};

// ── Prescriptions ────────────────────────────────────────────────────────────
export const FORMULATIONS = ['Tablet', 'Capsule', 'Injection', 'Oral suspension / syrup', 'Oral powder / sachet',
  'Water-soluble powder (flock)', 'Feed additive', 'Ear drops', 'Eye drops / ointment', 'Cream / Ointment', 'Spray',
  'Shampoo', 'Pour-on / Spot-on', 'Bolus', 'Intramammary', 'Other'];
export const STRENGTH_UNITS = ['mg/tab', 'mg/cap', 'mg/ml', 'mg/g', 'mg/sachet'];
export const FREQUENCIES = ['Once only', 'Once daily (SID)', 'Twice daily (BID)', 'Three times daily (TID)',
  'Four times daily (QID)', 'Every 48 hours', 'Every 72 hours', 'Once weekly', 'Every 2 weeks', 'Once monthly',
  'As needed (PRN)', 'In drinking water daily', 'Other'];

// ── Preventive care (kept with vaccinations so the same reminders fire) ──────
export const DEWORMERS = ['Albendazole', 'Fenbendazole', 'Mebendazole', 'Ivermectin', 'Levamisole', 'Praziquantel',
  'Pyrantel pamoate', 'Febantel + Pyrantel + Praziquantel', 'Milbemycin oxime', 'Piperazine', 'Closantel', 'Oxfendazole',
  'Moxidectin', 'Triclabendazole', 'Other'];
export const ECTOPARASITICIDES = ['Fipronil (Frontline)', 'Selamectin', 'Fluralaner (Bravecto)', 'Afoxolaner (NexGard)',
  'Sarolaner (Simparica)', 'Amitraz', 'Cypermethrin', 'Deltamethrin', 'Permethrin', 'Imidacloprid', 'Ivermectin pour-on',
  'Flea/tick collar', 'Other'];

export const PREVENTIVE_KINDS = [
  { value: 'vaccination', label: 'Vaccine' },
  { value: 'deworming', label: 'Deworming' },
  { value: 'ectoparasite', label: 'Flea / Tick' },
] as const;

// Common in-clinic and send-out tests a doctor can request (tick several).
// [test, usual sample]
export const LAB_TESTS: [string, string][] = [
  ['Complete Blood Count (CBC)', 'Blood (EDTA)'],
  ['Packed Cell Volume (PCV) / Total Protein', 'Blood (EDTA)'],
  ['Blood smear (haemoparasites)', 'Blood (EDTA)'],
  ['Biochemistry panel', 'Blood (serum)'],
  ['Liver panel (ALT, ALP, bilirubin)', 'Blood (serum)'],
  ['Kidney panel (urea, creatinine)', 'Blood (serum)'],
  ['Blood glucose', 'Blood'],
  ['Electrolytes', 'Blood (serum)'],
  ['Urinalysis', 'Urine'],
  ['Faecal floatation / direct smear', 'Faeces'],
  ['Parvovirus antigen test', 'Faeces / rectal swab'],
  ['Distemper antigen test', 'Eye / nasal swab'],
  ['Heartworm antigen test', 'Blood'],
  ['FIV / FeLV test', 'Blood'],
  ['Ehrlichia / Anaplasma / Babesia test', 'Blood'],
  ['Brucella test', 'Blood (serum)'],
  ['Skin scraping', 'Skin'],
  ['Ear cytology', 'Ear swab'],
  ['Fine-needle aspirate cytology', 'Aspirate'],
  ['Culture & sensitivity', 'Swab / fluid'],
  ['Fungal culture / Wood\'s lamp', 'Hair / skin'],
  ['Newcastle / Avian influenza test', 'Swab / blood'],
  ['Post-mortem', 'Carcass'],
  ['X-ray', 'Imaging'],
  ['Ultrasound', 'Imaging'],
];

// Presenting-complaint templates: tapping one fills the complaint and adds the
// questions a vet asks for it to the history box. `for` limits it to small
// animals, food animals or poultry; no `for` means every species.
export const COMPLAINT_TEMPLATES: { label: string; for?: 'small' | 'farm' | 'poultry'; questions: string[] }[] = [
  { label: 'Vomiting', questions: ['Since when, how many times a day', 'Food, bile, blood or foreign material', 'Eating and drinking', 'Diarrhoea too', 'Access to rubbish, bones, toys, plants or poisons', 'Diet change'] },
  { label: 'Diarrhoea', questions: ['Since when, how many times a day', 'Watery, mucus or blood', 'Vomiting too', 'Eating and drinking', 'Diet change or scavenging', 'Deworming date', 'Other animals affected'] },
  { label: 'Not eating', questions: ['Since when', 'Drinking', 'Vomiting or diarrhoea', 'Weight loss', 'Recent diet change or stress', 'Other signs'] },
  { label: 'Coughing', questions: ['Since when; dry or productive', 'Worse at night or with exercise', 'Breathing difficulty', 'Contact with other animals / kennel', 'Vaccination status'] },
  { label: 'Difficulty breathing', questions: ['Since when; sudden or gradual', 'Cough or nasal discharge', 'Trauma', 'Exercise intolerance', 'Gum colour noticed'] },
  { label: 'Itching / scratching', questions: ['Since when; where on the body', 'Ticks or fleas seen', 'Last ectoparasite treatment', 'Diet', 'Other animals or people itching', 'Previous treatment and response'] },
  { label: 'Skin lesions / hair loss', questions: ['Since when; where', 'Itchy or not', 'Spreading', 'Other animals or people affected', 'Previous treatment and response'] },
  { label: 'Ear problem', questions: ['Which ear; since when', 'Head shaking, scratching or smell', 'Discharge colour', 'Swimming or bathing', 'Previous ear problems and treatment'] },
  { label: 'Eye problem', questions: ['Which eye; since when', 'Discharge, redness, cloudiness or squinting', 'Trauma', 'Rubbing the eye', 'Previous treatment'] },
  { label: 'Lameness / limping', questions: ['Which leg; since when', 'Sudden or gradual', 'Trauma or fall', 'Weight-bearing or not', 'Worse after rest or exercise', 'Swelling noticed'] },
  { label: 'Wound / injury', questions: ['How and when it happened', 'Bite, cut, burn or road accident', 'Bleeding', 'Other injuries', 'First aid given'] },
  { label: 'Swelling / lump', questions: ['Where; since when', 'Growing quickly or slowly', 'Painful or not', 'Discharge', 'Appetite and weight'] },
  { label: 'Seizure / fits', questions: ['When; how long it lasted', 'How many in 24 hours', 'Possible poison (rat poison, organophosphate)', 'Behaviour before and after', 'Previous seizures; medicines'] },
  { label: 'Weakness / collapse', questions: ['Since when; sudden or gradual', 'Gum colour', 'Ticks seen recently', 'Vomiting, diarrhoea or bleeding', 'Possible poison'] },
  { label: 'Urinary problem', questions: ['Straining, blood or frequency', 'Passing urine at all (emergency if not)', 'Drinking more', 'Diet', 'Male or female; neutered'] },
  { label: 'Weight loss', questions: ['Since when; how much', 'Appetite', 'Drinking and urinating more', 'Vomiting or diarrhoea', 'Deworming date'] },
  { label: 'Tick infestation', questions: ['Where on the body; how many', 'Last tick treatment and product', 'Fever, weakness or pale gums', 'Other animals affected'] },
  { label: 'Bleeding', questions: ['From where; since when', 'Trauma', 'Rat poison access', 'Ticks recently', 'Bruising elsewhere'] },
  { label: 'Vaccination / check-up', questions: ['Previous vaccines and dates', 'Last deworming', 'Diet', 'Any concerns from the owner'] },
  { label: 'Difficult birth', questions: ['When labour started', 'Straining time without a birth', 'Number born so far', 'Discharge colour', 'Previous births', 'Mating date'] },
  { label: 'Bloat', for: 'farm', questions: ['Since when', 'Left side swollen', 'Recent feed change (legumes, grain)', 'Breathing difficulty', 'How many animals affected'] },
  { label: 'Abortion', for: 'farm', questions: ['Stage of pregnancy', 'How many animals affected', 'Retained placenta', 'Vaccination (Brucella etc.)', 'New animals brought in'] },
  { label: 'Drop in milk', for: 'farm', questions: ['Since when; which quarters', 'Milk appearance (clots, blood, watery)', 'Udder swelling or heat', 'Appetite and fever', 'Milking hygiene'] },
  { label: 'Sudden deaths', for: 'poultry', questions: ['How many died; over how many days', 'Age of the flock', 'Vaccination history (Newcastle, Gumboro, Fowl pox)', 'Signs before death', 'Feed and water source', 'New birds brought in'] },
  { label: 'Drop in egg production', for: 'poultry', questions: ['From what % to what %', 'Since when', 'Shell quality (thin, soft, misshapen)', 'Feed change', 'Respiratory signs', 'Vaccination history'] },
  { label: 'Respiratory signs (flock)', for: 'poultry', questions: ['Sneezing, rales, nasal discharge or swollen face', 'Since when; how many birds', 'Deaths', 'Ventilation and litter', 'Vaccination history'] },
  { label: 'Bloody droppings', for: 'poultry', questions: ['Since when; how many birds', 'Age of the birds', 'Litter condition (wet?)', 'Anticoccidial in feed or water', 'Deaths'] },
];
