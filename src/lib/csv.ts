import Papa from 'papaparse';
import { z } from 'zod';

const CsvInventoryRowSchema = z.object({
  medicineName: z.string().trim().min(1).max(140),
  genericName: z.string().trim().min(1).max(140),
  strength: z.string().trim().max(60).optional().default(''),
  form: z
    .enum(['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'ointment', 'powder', 'other'])
    .optional()
    .default('tablet'),
  batchNumber: z.string().trim().min(1).max(60),
  quantity: z.coerce.number().min(0),
  lowStockThreshold: z.coerce.number().min(0).optional().default(20),
  purchasePrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0),
  manufactureDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid manufactureDate'),
  expiryDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid expiryDate'),
  supplier: z.string().trim().min(1).max(160),
});

export type ValidatedCsvInventoryRow = z.infer<typeof CsvInventoryRowSchema>;

export interface CsvParseResult {
  validRows: ValidatedCsvInventoryRow[];
  errors: Array<{ rowNumber: number; message: string }>;
}

/**
 * Parses and validates pharmacy inventory CSV rows.
 * Accepts standard camelCase or snake_case column headers.
 */
export function parseInventoryCsv(csvText: string): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const validRows: ValidatedCsvInventoryRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  parsed.data.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-based + header row
    const normalized = {
      medicineName: raw.medicineName ?? raw.medicine_name ?? raw.medicine ?? '',
      genericName: raw.genericName ?? raw.generic_name ?? raw.generic ?? '',
      strength: raw.strength ?? '',
      form: (raw.form ?? 'tablet').toLowerCase(),
      batchNumber: raw.batchNumber ?? raw.batch_number ?? raw.batch ?? '',
      quantity: raw.quantity ?? raw.qty ?? '',
      lowStockThreshold: raw.lowStockThreshold ?? raw.low_stock_threshold ?? '20',
      purchasePrice: raw.purchasePrice ?? raw.purchase_price ?? '0',
      sellingPrice: raw.sellingPrice ?? raw.selling_price ?? '0',
      mrp: raw.mrp ?? '0',
      manufactureDate: raw.manufactureDate ?? raw.manufacture_date ?? raw.mfg_date ?? '',
      expiryDate: raw.expiryDate ?? raw.expiry_date ?? raw.exp_date ?? '',
      supplier: raw.supplier ?? 'Unknown Supplier',
    };

    const result = CsvInventoryRowSchema.safeParse(normalized);
    if (!result.success) {
      errors.push({
        rowNumber,
        message: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
    } else if (Date.parse(result.data.expiryDate) <= Date.parse(result.data.manufactureDate)) {
      errors.push({
        rowNumber,
        message: 'expiryDate must be after manufactureDate',
      });
    } else {
      validRows.push(result.data);
    }
  });

  return { validRows, errors };
}

export interface ExportableInventoryItem {
  medicineName: string;
  genericName: string;
  strength: string;
  form: string;
  batchNumber: string;
  quantity: number;
  lowStockThreshold: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  manufactureDate: Date | string;
  expiryDate: Date | string;
  supplier: string;
}

/**
 * Serializes pharmacy inventory items to RFC-4180 CSV with ISO dates.
 */
export function serializeInventoryCsv(items: ExportableInventoryItem[]): string {
  const rows = items.map((item) => ({
    medicineName: item.medicineName,
    genericName: item.genericName,
    strength: item.strength,
    form: item.form,
    batchNumber: item.batchNumber,
    quantity: item.quantity,
    lowStockThreshold: item.lowStockThreshold,
    purchasePrice: item.purchasePrice,
    sellingPrice: item.sellingPrice,
    mrp: item.mrp,
    manufactureDate: new Date(item.manufactureDate).toISOString().slice(0, 10),
    expiryDate: new Date(item.expiryDate).toISOString().slice(0, 10),
    supplier: item.supplier,
  }));

  return Papa.unparse(rows, { header: true });
}
