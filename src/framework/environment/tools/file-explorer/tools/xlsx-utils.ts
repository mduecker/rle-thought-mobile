import type { Buffer } from 'node:buffer';
import fs from 'node:fs/promises';
import * as XLSX from '@e965/xlsx';

/**
 * XLSX cell value types
 */
type CellValue = string | number | boolean | Date | null | undefined;

/**
 * Load a workbook from a file path
 */
export const loadWorkbook = async (filePath: string): Promise<XLSX.WorkBook> => {
  const buffer = await fs.readFile(filePath);
  return XLSX.read(buffer, { type: 'buffer' });
};

/**
 * Save a workbook to a file path
 */
export const saveWorkbook = async (workbook: XLSX.WorkBook, filePath: string): Promise<void> => {
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  await fs.writeFile(filePath, buffer);
};

/**
 * Parse A1 notation to get row and column indices
 * Examples: "A1" -> {row: 0, col: 0}, "B10" -> {row: 9, col: 1}
 */
export const parseA1 = (a1: string): { row: number; col: number } => {
  const match = a1.match(/^([A-Z]+)(\d+)$/);
  if (!match) {
    throw new Error(`Invalid A1 notation: ${a1}`);
  }

  const colStr = match[1]!;
  const rowStr = match[2]!;

  // Convert column letters to number (A=0, B=1, ..., Z=25, AA=26, etc.)
  let col = 0;
  for (let i = 0; i < colStr.length; i++) {
    col = col * 26 + (colStr.charCodeAt(i) - 64);
  }
  col -= 1; // Convert to 0-based

  const row = Number.parseInt(rowStr, 10) - 1; // Convert to 0-based

  return { row, col };
};

/**
 * Parse A1 range notation
 * Examples: "A1:B10" -> {start: {row: 0, col: 0}, end: {row: 9, col: 1}}
 */
export const parseA1Range = (
  range: string
): {
  start: { row: number; col: number };
  end: { row: number; col: number };
} => {
  const parts = range.split(':');
  if (parts.length !== 2) {
    throw new Error(`Invalid A1 range: ${range}`);
  }

  return {
    start: parseA1(parts[0]!),
    end: parseA1(parts[1]!),
  };
};

/**
 * Convert column number to letter (0 -> A, 1 -> B, ..., 25 -> Z, 26 -> AA)
 */
export const colNumToLetter = (col: number): string => {
  let letter = '';
  let num = col + 1;

  while (num > 0) {
    const remainder = (num - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    num = Math.floor((num - 1) / 26);
  }

  return letter;
};

/**
 * Convert row/col indices to A1 notation
 */
export const toA1 = (row: number, col: number): string => {
  return `${colNumToLetter(col)}${row + 1}`;
};

/**
 * Get values from a range in a worksheet
 */
export const getRangeValues = (worksheet: XLSX.WorkSheet, range: string): CellValue[][] => {
  const { start, end } = parseA1Range(range);

  const values: CellValue[][] = [];

  for (let r = start.row; r <= end.row; r++) {
    const row: CellValue[] = [];
    for (let c = start.col; c <= end.col; c++) {
      const cellAddress = toA1(r, c);
      // XLSX worksheet cells are indexed by string and can be any cell type
      const cell = worksheet[cellAddress] as XLSX.CellObject | undefined;
      if (cell && 'v' in cell) {
        // XLSX cell values can be various types, ensure it matches our CellValue type
        // cell.v is typed as any by XLSX library, so we need to validate it
        // Use type assertion to convert from XLSX's any type to unknown, then validate
        const cellValue = cell.v as unknown;
        if (
          typeof cellValue === 'string' ||
          typeof cellValue === 'number' ||
          typeof cellValue === 'boolean' ||
          cellValue instanceof Date ||
          cellValue === null ||
          cellValue === undefined
        ) {
          row.push(cellValue as CellValue);
        } else {
          row.push(String(cellValue) as CellValue);
        }
      } else {
        row.push(undefined);
      }
    }
    values.push(row);
  }

  return values;
};

/**
 * Set values in a range in a worksheet
 */
export const setRangeValues = (worksheet: XLSX.WorkSheet, range: string, values: CellValue[][]): void => {
  const { start } = parseA1Range(range);

  values.forEach((row, rowOffset) => {
    row.forEach((value, colOffset) => {
      const cellAddress = toA1(start.row + rowOffset, start.col + colOffset);
      if (value === undefined || value === null) {
        delete worksheet[cellAddress];
      } else {
        worksheet[cellAddress] = { v: value, t: typeof value === 'number' ? 'n' : 's' };
      }
    });
  });

  // Update worksheet range
  updateWorksheetRange(worksheet);
};

/**
 * Set a single cell value
 */
export const setCellValue = (worksheet: XLSX.WorkSheet, cell: string, value: CellValue): void => {
  if (value === undefined || value === null) {
    delete worksheet[cell];
  } else {
    worksheet[cell] = { v: value, t: typeof value === 'number' ? 'n' : 's' };
  }

  updateWorksheetRange(worksheet);
};

/**
 * Update the worksheet's !ref property based on actual cell data
 */
const updateWorksheetRange = (worksheet: XLSX.WorkSheet): void => {
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');

  Object.keys(worksheet).forEach(key => {
    if (key.startsWith('!')) return;

    const cellRef = XLSX.utils.decode_cell(key);
    if (cellRef.r > range.e.r) range.e.r = cellRef.r;
    if (cellRef.c > range.e.c) range.e.c = cellRef.c;
  });

  worksheet['!ref'] = XLSX.utils.encode_range(range);
};
