/**
 * FICTIONAL demo data. Brand and manufacturer names are invented ("Demo…",
 * "Sample…", "Example…") so the demo cannot be mistaken for a real price list.
 * Prices are illustrative only.
 */
export type DemoMedicine = {
  name: string;
  generic: string;
  brand: string;
  mfr: string;
  strength: string;
  form: string;
  pack: string;
  mrp: number; // rupees per pack
  qty: number | null; // null = quantity not reported
  batch: string;
  expiry: string; // YYYY-MM-DD
};

const MFRS = ["Demo Labs Pvt Ltd (fictional)", "Sample Healthcare (fictional)", "Example Pharmaceuticals (fictional)", "Specimen Remedies (fictional)"];

const BASE: Array<[string, string, string, string, string, number]> = [
  ["Paracetamol", "Paracetamol", "500 mg", "Tablet", "Strip of 10", 22],
  ["Paracetamol", "Paracetamol", "650 mg", "Tablet", "Strip of 15", 34],
  ["Paracetamol Suspension", "Paracetamol", "125 mg/5 ml", "Suspension", "Bottle of 60 ml", 48],
  ["Ibuprofen", "Ibuprofen", "400 mg", "Tablet", "Strip of 10", 28],
  ["Cetirizine", "Cetirizine hydrochloride", "10 mg", "Tablet", "Strip of 10", 19],
  ["Levocetirizine", "Levocetirizine dihydrochloride", "5 mg", "Tablet", "Strip of 10", 42],
  ["Amoxicillin", "Amoxicillin", "500 mg", "Capsule", "Strip of 10", 96],
  ["Amoxicillin + Clavulanic Acid", "Amoxicillin + Potassium clavulanate", "625 mg", "Tablet", "Strip of 6", 168],
  ["Azithromycin", "Azithromycin", "500 mg", "Tablet", "Strip of 3", 72],
  ["Ciprofloxacin", "Ciprofloxacin", "500 mg", "Tablet", "Strip of 10", 58],
  ["Metformin", "Metformin hydrochloride", "500 mg", "Tablet", "Strip of 10", 18],
  ["Metformin SR", "Metformin hydrochloride (sustained release)", "1000 mg", "Tablet", "Strip of 10", 46],
  ["Glimepiride", "Glimepiride", "2 mg", "Tablet", "Strip of 10", 64],
  ["Amlodipine", "Amlodipine besilate", "5 mg", "Tablet", "Strip of 10", 26],
  ["Telmisartan", "Telmisartan", "40 mg", "Tablet", "Strip of 10", 72],
  ["Losartan", "Losartan potassium", "50 mg", "Tablet", "Strip of 10", 54],
  ["Atorvastatin", "Atorvastatin calcium", "10 mg", "Tablet", "Strip of 10", 88],
  ["Rosuvastatin", "Rosuvastatin calcium", "10 mg", "Tablet", "Strip of 10", 142],
  ["Pantoprazole", "Pantoprazole sodium", "40 mg", "Tablet", "Strip of 15", 118],
  ["Omeprazole", "Omeprazole", "20 mg", "Capsule", "Strip of 15", 62],
  ["Ranitidine-free Famotidine", "Famotidine", "20 mg", "Tablet", "Strip of 10", 24],
  ["Domperidone", "Domperidone", "10 mg", "Tablet", "Strip of 10", 32],
  ["Ondansetron", "Ondansetron", "4 mg", "Tablet", "Strip of 10", 52],
  ["Oral Rehydration Salts", "Oral rehydration salts (WHO formula)", "21.8 g", "Powder", "Sachet", 22],
  ["Montelukast + Levocetirizine", "Montelukast + Levocetirizine", "10 mg + 5 mg", "Tablet", "Strip of 10", 186],
  ["Salbutamol Inhaler", "Salbutamol", "100 mcg/dose", "Inhaler", "200 doses", 165],
  ["Budesonide Inhaler", "Budesonide", "200 mcg/dose", "Inhaler", "200 doses", 410],
  ["Levothyroxine", "Levothyroxine sodium", "50 mcg", "Tablet", "Bottle of 100", 168],
  ["Vitamin D3", "Cholecalciferol", "60000 IU", "Capsule", "Strip of 4", 128],
  ["Calcium + Vitamin D3", "Calcium carbonate + Cholecalciferol", "500 mg + 250 IU", "Tablet", "Strip of 15", 112],
  ["Iron + Folic Acid", "Ferrous ascorbate + Folic acid", "100 mg + 1.5 mg", "Tablet", "Strip of 10", 96],
  ["Multivitamin", "Multivitamin and multimineral", "—", "Capsule", "Strip of 15", 145],
  ["Diclofenac Gel", "Diclofenac diethylamine", "1.16% w/w", "Gel", "Tube of 30 g", 98],
  ["Clotrimazole Cream", "Clotrimazole", "1% w/w", "Cream", "Tube of 15 g", 74],
  ["Mupirocin Ointment", "Mupirocin", "2% w/w", "Ointment", "Tube of 5 g", 132],
  ["Povidone Iodine Solution", "Povidone-iodine", "5% w/v", "Solution", "Bottle of 100 ml", 89],
  ["Chlorpheniramine Cough Syrup", "Chlorpheniramine + Dextromethorphan", "2 mg + 10 mg/5 ml", "Syrup", "Bottle of 100 ml", 104],
  ["Ambroxol Syrup", "Ambroxol hydrochloride", "30 mg/5 ml", "Syrup", "Bottle of 100 ml", 86],
  ["Insulin Glargine", "Insulin glargine", "100 IU/ml", "Injection", "Cartridge of 3 ml", 720],
  ["Human Insulin 30/70", "Human insulin (30% soluble, 70% isophane)", "40 IU/ml", "Injection", "Vial of 10 ml", 168],
  ["Enoxaparin", "Enoxaparin sodium", "40 mg/0.4 ml", "Injection", "Prefilled syringe", 380],
  ["Ceftriaxone", "Ceftriaxone sodium", "1 g", "Injection", "Vial", 64],
  ["Normal Saline", "Sodium chloride", "0.9% w/v", "Infusion", "Bottle of 500 ml", 34],
  ["Ringer Lactate", "Compound sodium lactate", "—", "Infusion", "Bottle of 500 ml", 42],
  ["Dextrose 5%", "Dextrose", "5% w/v", "Infusion", "Bottle of 500 ml", 38],
  ["Clopidogrel", "Clopidogrel bisulfate", "75 mg", "Tablet", "Strip of 10", 92],
  ["Aspirin (low dose)", "Acetylsalicylic acid", "75 mg", "Tablet", "Strip of 14", 12],
  ["Furosemide", "Furosemide", "40 mg", "Tablet", "Strip of 15", 14],
  ["Spironolactone", "Spironolactone", "25 mg", "Tablet", "Strip of 15", 48],
  ["Prednisolone", "Prednisolone", "10 mg", "Tablet", "Strip of 10", 21],
  ["Hydroxychloroquine", "Hydroxychloroquine sulfate", "200 mg", "Tablet", "Strip of 15", 98],
  ["Albendazole", "Albendazole", "400 mg", "Tablet", "Strip of 1", 14],
  ["Metronidazole", "Metronidazole", "400 mg", "Tablet", "Strip of 15", 26],
  ["Fluconazole", "Fluconazole", "150 mg", "Tablet", "Strip of 1", 24],
  ["Doxycycline", "Doxycycline hyclate", "100 mg", "Capsule", "Strip of 10", 64],
  ["Sitagliptin", "Sitagliptin phosphate", "100 mg", "Tablet", "Strip of 7", 182],
  ["Escitalopram", "Escitalopram oxalate", "10 mg", "Tablet", "Strip of 10", 94],
  ["Eye Lubricant Drops", "Carboxymethylcellulose sodium", "0.5% w/v", "Eye drops", "Bottle of 10 ml", 118],
  ["Ciprofloxacin Eye Drops", "Ciprofloxacin", "0.3% w/v", "Eye drops", "Bottle of 5 ml", 22],
  ["Lactulose Solution", "Lactulose", "10 g/15 ml", "Solution", "Bottle of 100 ml", 156],
];

/** Deterministic pseudo-random generator so the demo is stable between runs. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function demoMedicines(seed = 7): DemoMedicine[] {
  const r = rng(seed);
  const out: DemoMedicine[] = [];
  BASE.forEach(([name, generic, strength, form, pack, mrp], i) => {
    const roll = r();
    const qty = roll < 0.1 ? 0 : roll < 0.18 ? null : roll < 0.28 ? Math.floor(r() * 8) + 1 : Math.floor(r() * 180) + 12;
    const month = ((i * 5) % 12) + 1;
    const year = 2027 + (i % 3);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    out.push({
      name,
      generic,
      brand: `Demo${name.split(" ")[0]!.slice(0, 6)} ${strength.split(" ")[0]}`,
      mfr: MFRS[i % MFRS.length]!,
      strength,
      form,
      pack,
      mrp,
      qty,
      batch: `DM${String(2400 + i * 7).padStart(5, "0")}`,
      expiry: `${year}-${String(month).padStart(2, "0")}-${lastDay}`,
    });
  });
  // A second batch of the first medicine, and one batch that has already expired
  // (the public site must show it as "Expired – not for sale", never as available).
  const first = out[0]!;
  out.push({ ...first, batch: "DM09901", qty: 40, expiry: "2028-06-30" });
  const expired = out[10]!;
  out.push({ ...expired, batch: "DM00013", qty: 6, expiry: "2025-03-31" });
  return out;
}

export function svgLogo(initials: string, colour: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="96" fill="${colour}"/><path d="M226 120h60v106h106v60H286v106h-60V286H120v-60h106z" fill="#ffffff" opacity="0.18"/><text x="256" y="300" font-size="150" font-weight="700" text-anchor="middle" fill="#ffffff" font-family="Helvetica, Arial, sans-serif">${initials}</text></svg>`;
}

/** Neutral illustrated avatar (not a photograph of a real person). */
export function svgAvatar(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="#DDF3E7"/><circle cx="240" cy="230" r="110" fill="#7FA392"/><path d="M60 600c0-120 80-200 180-200s180 80 180 200z" fill="#0B5D3B"/><rect x="160" y="470" width="160" height="40" rx="8" fill="#ffffff"/><text x="240" y="498" font-size="26" text-anchor="middle" fill="#0B5D3B" font-family="Helvetica, Arial, sans-serif" font-weight="700">SAMPLE</text></svg>`;
}
