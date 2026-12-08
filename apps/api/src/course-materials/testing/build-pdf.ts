// Builds small PDFs in memory for the tests: no binary fixture in the repository, and every
// trapped case (no text, image, encrypted, copy forbidden, too many pages) is written in a few
// readable lines.
import { createHash } from 'node:crypto';

/**
 * - `unknown-password`: PDF.js asks for a password it does not have.
 * - `copy-forbidden` / `copy-allowed`: opens without a password (empty user password), like many
 *   official documents, with or without the right to copy.
 */
export type PdfEncryption = 'unknown-password' | 'copy-forbidden' | 'copy-allowed';

export interface BuildPdfOptions {
  encryption?: PdfEncryption;
  /** Pages (from 1) that also draw an image, like a diagram or a screenshot in a real document. */
  imagePages?: readonly number[];
  /** A text drawn on page 1 but above the page, where no reader sees it. */
  offPageText?: string;
}

/** Escapes a PDF literal string `( … )`. */
const pdfString = (text: string): string =>
  text.replace(/[\\()]/g, (character) => `\\${character}`);

/** A "binary string": one character per byte, as a PDF file is built here. */
const toBytes = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));
const fromBytes = (bytes: Uint8Array): string => String.fromCharCode(...bytes);
const md5 = (...parts: Uint8Array[]): Uint8Array => {
  const hash = createHash('md5');
  for (const part of parts) hash.update(part);
  return hash.digest();
};

/** RC4, the cipher of the oldest PDF encryption (40-bit key, revision 2): enough for a test. */
function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const state = Array.from({ length: 256 }, (_, index) => index);
  const swap = (a: number, b: number): void => {
    [state[a], state[b]] = [state[b] ?? 0, state[a] ?? 0];
  };
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + (state[i] ?? 0) + (key[i % key.length] ?? 0)) % 256;
    swap(i, j);
  }
  const output = new Uint8Array(data.length);
  for (let n = 0, i = 0, j = 0; n < data.length; n++) {
    i = (i + 1) % 256;
    j = (j + (state[i] ?? 0)) % 256;
    swap(i, j);
    output[n] = (data[n] ?? 0) ^ (state[((state[i] ?? 0) + (state[j] ?? 0)) % 256] ?? 0);
  }
  return output;
}

/** The padding of the PDF specification (algorithm 2), also the empty user password. */
const PASSWORD_PADDING = Uint8Array.from([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);
const OWNER_KEY = new Uint8Array(32).fill(0xab);
const FILE_ID = new Uint8Array(16);
/** Permissions (`/P`): all rights; bit 5 (value 16) is the right to copy. */
const ALL_RIGHTS = -4;
const COPY_RIGHT = 16;

/** The file key for an empty user password (PDF specification, algorithm 2, revision 2). */
function fileKey(permissions: number): Uint8Array {
  const p = new Uint8Array(4);
  new DataView(p.buffer).setUint32(0, permissions >>> 0, true);
  return md5(PASSWORD_PADDING, OWNER_KEY, p, FILE_ID).subarray(0, 5);
}

/**
 * One page per text; an empty text gives a page without any text operator (like a scanned page).
 * Each line of a text (`\n`) is drawn under the previous one: keep them short, as PDF.js drops the
 * text drawn past the edge of the page. ASCII only (the Helvetica font reads Latin-1, the file is
 * written byte by byte): enough here.
 */
export function buildPdf(
  pageTexts: readonly string[],
  { encryption, imagePages = [], offPageText }: BuildPdfOptions = {},
): Uint8Array {
  const permissions = encryption === 'copy-forbidden' ? ALL_RIGHTS & ~COPY_RIGHT : ALL_RIGHTS;
  // A PDF that opens without a password still encrypts its streams, each with its own key.
  const key =
    encryption === 'copy-forbidden' || encryption === 'copy-allowed'
      ? fileKey(permissions)
      : undefined;
  const objects: string[] = [];
  const add = (body: string): number => objects.push(body);
  const addStream = (dictionary: string, data: string): number => {
    const number = objects.length + 1;
    // Object number on 3 bytes, generation 0 on 2 bytes, little-endian (algorithm 1).
    const objectKey =
      key && md5(key, Uint8Array.of(number, number >> 8, number >> 16, 0, 0)).subarray(0, 10);
    const bytes = objectKey ? fromBytes(rc4(objectKey, toBytes(data))) : data;
    return add(`<< ${dictionary} /Length ${bytes.length} >>\nstream\n${bytes}\nendstream`);
  };

  const catalog = add('');
  const pagesRef = add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  // A 2 x 2 grey image, written in hexadecimal.
  const image = addStream(
    '/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode',
    '00FF00FF>',
  );
  const pageRefs = pageTexts.map((text, index) => {
    const hasImage = imagePages.includes(index + 1);
    const operators = [
      ...(hasImage ? ['q 200 0 0 200 72 400 cm /Im1 Do Q'] : []),
      ...(text === ''
        ? []
        : [
            // `'` moves to the next line (leading of 14 points set by TL), then draws the string.
            `BT /F1 12 Tf 14 TL 72 734 Td ${text
              .split('\n')
              .map((line) => `(${pdfString(line)}) '`)
              .join(' ')} ET`,
          ]),
      ...(offPageText !== undefined && index === 0
        ? [`BT /F1 12 Tf 72 900 Td (${pdfString(offPageText)}) Tj ET`]
        : []),
    ];
    const content = addStream('', operators.join('\n'));
    const xObjects = hasImage ? ` /XObject << /Im1 ${image} 0 R >>` : '';
    return add(
      `<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >>${xObjects} >> /Contents ${content} 0 R >>`,
    );
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesRef} 0 R >>`;
  objects[pagesRef - 1] =
    `<< /Type /Pages /Kids [${pageRefs.map((ref) => `${ref} 0 R`).join(' ')}] /Count ${pageRefs.length} >>`;
  const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');
  // Unknown password: a `/U` that matches no password. Otherwise the `/U` of the empty password.
  const userKey = key ? hex(rc4(key, PASSWORD_PADDING)) : 'cd'.repeat(32);
  const encrypt = encryption
    ? add(
        `<< /Filter /Standard /V 1 /R 2 /O <${hex(OWNER_KEY)}> /U <${userKey}> /P ${permissions} >>`,
      )
    : undefined;

  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  const id = `<${hex(FILE_ID)}>`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${
    encrypt ? ` /Encrypt ${encrypt} 0 R /ID [${id} ${id}]` : ''
  } >>\nstartxref\n${xref}\n%%EOF\n`;
  return toBytes(pdf);
}
