import { buildXlsx } from "./xlsx-writer";

export const TEMPLATE_HEADERS = [
  "Medicine Name", "Generic Name", "Brand Name", "Manufacturer", "Strength", "Dosage Form", "Pack Size",
  "Batch No", "Expiry", "Quantity", "Unit", "Availability", "MRP", "Selling Price", "Purchase Price", "PTR", "PTC", "Price Unit",
];

/** Example rows are fictional and exist only to show the expected format. */
export const TEMPLATE_EXAMPLES = [
  ["Paracetamol 500 (EXAMPLE)", "Paracetamol", "ExampleBrand", "Example Pharma Ltd", "500 mg", "Tablet", "10 tablets", "EX1234", "08/2027", "120", "strip", "", "30.00", "28.50", "21.00", "24.00", "30.00", "per strip of 10"],
  ["Amoxicillin 250 (EXAMPLE)", "Amoxicillin", "", "Example Pharma Ltd", "250 mg/5 ml", "Suspension", "60 ml", "EX5678", "31/03/2027", "0", "bottle", "", "75.00", "75.00", "", "", "", "per bottle"],
];

export function buildImportTemplateXlsx(): Uint8Array {
  return buildXlsx([
    {
      name: "Inventory",
      rows: [TEMPLATE_HEADERS, ...TEMPLATE_EXAMPLES],
      boldFirstRow: true,
      columnWidths: [30, 22, 16, 24, 14, 14, 14, 12, 12, 10, 10, 14, 10, 12, 14, 10, 10, 18],
    },
    {
      name: "Instructions",
      rows: [
        ["How to fill this template"],
        ["Delete the two EXAMPLE rows before uploading. Only 'Medicine Name' is required in every row."],
        ["Expiry: DD/MM/YYYY, MM/YYYY (e.g. 08/2027) or Aug-2027. A month-only expiry means the last day of that month."],
        ["Quantity: a number (0 means out of stock). Leave blank if you do not know the quantity - it will be shown as 'not reported', never as zero."],
        ["Availability (optional): In stock / Low / Out of stock. Leave blank to calculate from Quantity."],
        ["Prices are in rupees (e.g. 30.50). All prices in a row must be for the same Price Unit (e.g. per strip of 10)."],
        ["Hospital pharmacies: Purchase Price is the actual procurement price. Do not estimate missing prices - leave them blank."],
        ["You can also upload your billing software's own export (CSV or XLSX) and match its columns on the next screen."],
        ["फ़ाइल अपलोड करने से पहले उदाहरण वाली पंक्तियाँ हटा दें। हर पंक्ति में केवल 'Medicine Name' आवश्यक है।"],
      ],
      columnWidths: [140],
    },
  ]);
}
