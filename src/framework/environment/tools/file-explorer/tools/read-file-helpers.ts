import type { Buffer } from 'node:buffer';
import fs from 'node:fs/promises';
import * as XLSX from '@e965/xlsx';

export const readTxt = async (path: string): Promise<string> => {
  return await fs.readFile(path, 'utf8');
};

export const readCsv = async (path: string): Promise<string> => {
  return await fs.readFile(path, 'utf8');
};

export const readJson = async (path: string): Promise<string> => {
  const raw = await fs.readFile(path, 'utf8');
  try {
    const parsed = JSON.parse(raw) as unknown;
    return JSON.stringify(parsed, null, 2);
  } catch (error) {
    throw new Error(`Unable to parse JSON file at ${path}: ${(error as Error).message}`);
  }
};

export const readExcel = async (path: string): Promise<string> => {
  const buffer = await fs.readFile(path);
  const csv = xlsxBufferToCsv(buffer);
  return csv;
};

export const xlsxBufferToCsv = (buffer: Buffer): string => {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return '';
  }
  const worksheet = workbook.Sheets[firstSheetName]!;
  // Default CSV options: comma delimiter, LF line endings
  return XLSX.utils.sheet_to_csv(worksheet, { FS: ',', RS: '\n' });
};

export const readPdf = async (path: string): Promise<string> => {
  // For now, return base64 encoded PDF
  const buffer = await fs.readFile(path);
  return `data:application/pdf;base64,${buffer.toString('base64')}`;
};

export const readJpg = async (path: string): Promise<string> => {
  const buffer = await fs.readFile(path);
  return `data:image/jpeg;base64,${buffer.toString('base64')}`;
};

export const readBinaryAsDataUrl = async (filePath: string, mimeType: string): Promise<string> => {
  const buffer = await fs.readFile(filePath);
  const base64 = buffer.toString('base64');
  return `data:${mimeType};base64,${base64}`;
};
