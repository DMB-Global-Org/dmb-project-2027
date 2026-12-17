import { appError } from '../common/graphql-error.js';
import {
  email as emailSchema,
  normalizedPhone,
  partnerNumber as partnerNumberSchema,
} from '../common/field-schemas.js';

/** Limits of one import: a structure export is far smaller. */
export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_IMPORT_ROWS = 2000;

/** What is wrong with a row; such a row is never imported. */
export type RowProblem = 'partner_number' | 'email' | 'country';

/**
 * One person of an Amway structure export (decision 96). Only the columns the
 * application stores are read: address, dates and business figures are not
 * (data minimization).
 */
export interface AmwayRow {
  /** Line in the file, counted from 1, for messages. */
  line: number;
  partnerNumber: string | null;
  /**
   * Index in the returned array of the row this person stands under: the
   * nearest row above with a level lower by one (decision 109). Null for the
   * first row, which has nobody above it.
   */
  parent: number | null;
  /**
   * Partner number of the sponsor: the parent row's number; for the first row,
   * the value of the sponsor column, the only place that column is used.
   */
  sponsorNumber: string | null;
  /** ISO 3166-1 alpha-2, or null when the name is not recognized. */
  country: string | null;
  /** The country as written in the file. */
  countryName: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  problems: RowProblem[];
}

/**
 * Column names per export language. Amway writes the export in the language of
 * the account owner; only Polish and English files are supported (decision 98).
 * A file must use one language for all columns.
 */
const COLUMNS_BY_LANGUAGE = [
  {
    level: 'Poziom PA',
    partnerNumber: 'Numer PA',
    sponsorNumber: 'Numer PA osoby rekomendującej',
    country: 'Kraj',
    name: 'Nazwisko',
    phone: 'Telefon',
    email: 'E-mail',
  },
  {
    level: 'ABO Level',
    partnerNumber: 'ABO Number',
    sponsorNumber: 'Sponsor ABO Number',
    country: 'Country',
    name: 'Name',
    phone: 'Phone',
    email: 'Email',
  },
] as const;
type Columns = (typeof COLUMNS_BY_LANGUAGE)[number];
type Column = keyof Columns;

/**
 * Reads an Amway structure export (CSV, UTF-8, optional BOM). The export
 * starts with a few lines of its own before the header; the header is the line
 * that has the partner number column ("Numer PA" or "ABO Number"). Values start with an apostrophe (a spreadsheet
 * hint that they are text), which is dropped.
 */
export function parseAmwayExport(text: string): AmwayRow[] {
  if (Buffer.byteLength(text, 'utf8') > MAX_IMPORT_BYTES) {
    throw appError('IMPORT_TOO_LARGE');
  }
  const content = text.replace(/^﻿/, '');
  for (const delimiter of [',', ';']) {
    const records = parseCsv(content, delimiter);
    const headerAt = records.findIndex((r) =>
      COLUMNS_BY_LANGUAGE.some((names) =>
        r.some((cell) => clean(cell) === names.partnerNumber),
      ),
    );
    if (headerAt < 0) continue;
    const index = columnIndex(records[headerAt]!);
    if (!index) throw appError('IMPORT_FILE_INVALID');

    const rows: AmwayRow[] = [];
    // The export lists the tree depth first: the path from the first row down
    // to the previous one, by level.
    const path: number[] = [];
    let firstLevel = 0;
    for (let i = headerAt + 1; i < records.length; i++) {
      const record = records[i]!;
      if (record.every((cell) => clean(cell) === '')) continue;
      if (rows.length === MAX_IMPORT_ROWS) throw appError('IMPORT_TOO_LARGE');
      const row = toRow(record, index, i + 1);

      // A missing level, a skipped level or a second top row would put people
      // under the wrong sponsor, so the whole file is refused (decision 109).
      const written = clean(record[index.level] ?? '');
      const level = /^\d+$/.test(written) ? Number(written) : NaN;
      if (rows.length === 0) firstLevel = level;
      const depth = level - firstLevel;
      if (
        Number.isNaN(depth) ||
        (rows.length > 0 && (depth < 1 || depth > path.length))
      ) {
        throw appError('IMPORT_LEVELS_INVALID', { line: String(i + 1) });
      }
      path.length = depth;
      const parent = path.at(-1) ?? null;
      if (parent !== null) {
        row.parent = parent;
        row.sponsorNumber = rows[parent]!.partnerNumber;
      }
      path.push(rows.length);
      rows.push(row);
    }
    return rows;
  }
  throw appError('IMPORT_FILE_INVALID');
}

function columnIndex(header: string[]): Record<Column, number> | null {
  const names = header.map(clean);
  for (const language of COLUMNS_BY_LANGUAGE) {
    if (!names.includes(language.partnerNumber)) continue;
    const result = {} as Record<Column, number>;
    for (const column of Object.keys(language) as Column[]) {
      const at = names.indexOf(language[column]);
      if (at < 0) return null;
      result[column] = at;
    }
    return result;
  }
  return null;
}

function toRow(
  record: string[],
  index: Record<Column, number>,
  line: number,
): AmwayRow {
  const value = (column: Column) => clean(record[index[column]] ?? '');
  const problems: RowProblem[] = [];

  const number = partnerNumberSchema.safeParse(value('partnerNumber'));
  if (!number.success) problems.push('partner_number');
  const sponsor = partnerNumberSchema.safeParse(value('sponsorNumber'));
  const mail = emailSchema.safeParse(value('email'));
  if (!mail.success) problems.push('email');
  const countryName = value('country');
  const country = countryCode(countryName);
  if (!country) problems.push('country');
  const { firstName, lastName } = splitName(value('name'));

  return {
    line,
    partnerNumber: number.success ? number.data : null,
    parent: null,
    sponsorNumber: sponsor.success ? sponsor.data : null,
    country,
    countryName,
    firstName,
    lastName,
    phone: parsePhone(value('phone')),
    email: mail.success ? mail.data : null,
    problems,
  };
}

/** Drops surrounding spaces and the leading apostrophe of a text cell. */
function clean(cell: string): string {
  return cell.trim().replace(/^'/, '').trim();
}

/** "KUSTOSZ, MAREK" -> Marek Kustosz; a name typed in mixed case stays as it is. */
export function splitName(value: string): {
  firstName: string | null;
  lastName: string | null;
} {
  const comma = value.indexOf(',');
  const last = comma < 0 ? value : value.slice(0, comma);
  const first = comma < 0 ? '' : value.slice(comma + 1);
  return {
    firstName: nameCase(first) || null,
    lastName: nameCase(last) || null,
  };
}

function nameCase(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed !== trimmed.toLocaleUpperCase('pl')) return trimmed;
  return trimmed
    .toLocaleLowerCase('pl')
    .replace(
      /(^|[\s-])(\p{L})/gu,
      (_, sep: string, letter: string) => sep + letter.toLocaleUpperCase('pl'),
    );
}

/** "Główny: +48 600 100 200" -> +48600100200; the first number if there are more. */
export function parsePhone(value: string): string | null {
  const first = value.split(/[;\n]/)[0] ?? '';
  const number = first.replace(/^[^:+0-9]*:/, '').trim();
  const parsed = normalizedPhone.safeParse(number);
  return parsed.success ? parsed.data : null;
}

let namesToCodes: Map<string, string> | null = null;

/** The ISO code of a country name in Polish, German or English ("Polska" -> PL). */
export function countryCode(name: string): string | null {
  if (!namesToCodes) {
    namesToCodes = new Map();
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const locale of ['en', 'de', 'pl']) {
      const names = new Intl.DisplayNames([locale], { type: 'region' });
      for (const a of letters) {
        for (const b of letters) {
          const code = a + b;
          const display = names.of(code);
          if (display && display !== code) {
            namesToCodes.set(normalize(display), code);
          }
        }
      }
    }
  }
  const key = normalize(name);
  if (/^[a-z]{2}$/.test(key)) return key.toUpperCase();
  return namesToCodes.get(key) ?? null;
}

const normalize = (value: string) =>
  value.normalize('NFC').trim().toLocaleLowerCase('pl');

/** RFC 4180: quoted fields may hold the delimiter, line breaks and "" for a quote. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === delimiter) {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}
