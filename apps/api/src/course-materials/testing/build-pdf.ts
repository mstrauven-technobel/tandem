// Builds small PDFs in memory for the tests: no binary fixture in the repository, and every
// trapped case (no text, image, encrypted, too many pages) is written in a few readable lines.

export interface BuildPdfOptions {
  /** Adds an /Encrypt dictionary whose password is unknown: PDF.js asks for a password. */
  encrypted?: boolean;
  /** Pages (from 1) that also draw an image, like a diagram or a screenshot in a real document. */
  imagePages?: readonly number[];
  /** A text drawn on page 1 but above the page, where no reader sees it. */
  offPageText?: string;
}

/** Escapes a PDF literal string `( … )`. */
const pdfString = (text: string): string =>
  text.replace(/[\\()]/g, (character) => `\\${character}`);

/**
 * One page per text; an empty text gives a page without any text operator (like a scanned page).
 * ASCII only (the file is written in UTF-8, the Helvetica font reads Latin-1): enough for the tests.
 */
export function buildPdf(
  pageTexts: readonly string[],
  { encrypted = false, imagePages = [], offPageText }: BuildPdfOptions = {},
): Uint8Array {
  const objects: string[] = [];
  const add = (body: string): number => objects.push(body);

  const catalog = add('');
  const pagesRef = add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  // A 2 x 2 grey image, written in hexadecimal: no binary byte in the file.
  const imageData = '00FF00FF>';
  const image = add(
    `<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${imageData.length} >>\nstream\n${imageData}\nendstream`,
  );
  const pageRefs = pageTexts.map((text, index) => {
    const hasImage = imagePages.includes(index + 1);
    const operators = [
      ...(hasImage ? ['q 200 0 0 200 72 400 cm /Im1 Do Q'] : []),
      ...(text === '' ? [] : [`BT /F1 12 Tf 72 720 Td (${pdfString(text)}) Tj ET`]),
      ...(offPageText !== undefined && index === 0
        ? [`BT /F1 12 Tf 72 900 Td (${pdfString(offPageText)}) Tj ET`]
        : []),
    ];
    const stream = operators.join('\n');
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const xObjects = hasImage ? ` /XObject << /Im1 ${image} 0 R >>` : '';
    return add(
      `<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >>${xObjects} >> /Contents ${content} 0 R >>`,
    );
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesRef} 0 R >>`;
  objects[pagesRef - 1] =
    `<< /Type /Pages /Kids [${pageRefs.map((ref) => `${ref} 0 R`).join(' ')}] /Count ${pageRefs.length} >>`;
  const encrypt = encrypted
    ? add(`<< /Filter /Standard /V 1 /R 2 /O <${'ab'.repeat(32)}> /U <${'cd'.repeat(32)}> /P -4 >>`)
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
  const id = `<${'0'.repeat(32)}>`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${
    encrypt ? ` /Encrypt ${encrypt} 0 R /ID [${id} ${id}]` : ''
  } >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
