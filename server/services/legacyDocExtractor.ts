import { createRequire } from 'module';
import WordExtractor from 'word-extractor';

const require = createRequire(import.meta.url);
const OleCompoundDoc = require('word-extractor/lib/ole-compound-doc');
const BufferReader = require('word-extractor/lib/buffer-reader');

function decodeWin1252Byte(byte: number): string {
  const cp1252Extras: Record<number, number> = {
    0x80: 0x20ac,
    0x82: 0x201a,
    0x83: 0x0192,
    0x84: 0x201e,
    0x85: 0x2026,
    0x86: 0x2020,
    0x87: 0x2021,
    0x88: 0x02c6,
    0x89: 0x2030,
    0x8a: 0x0160,
    0x8b: 0x2039,
    0x8c: 0x0152,
    0x8e: 0x017d,
    0x91: 0x2018,
    0x92: 0x2019,
    0x93: 0x201c,
    0x94: 0x201d,
    0x95: 0x2022,
    0x96: 0x2013,
    0x97: 0x2014,
    0x98: 0x02dc,
    0x99: 0x2122,
    0x9a: 0x0161,
    0x9b: 0x203a,
    0x9c: 0x0153,
    0x9e: 0x017e,
    0x9f: 0x0178,
  };
  return String.fromCharCode(cp1252Extras[byte] ?? byte);
}

function decodeWin1252Buffer(buf: Buffer): string {
  let out = '';
  for (let i = 0; i < buf.length; i++) {
    out += decodeWin1252Byte(buf[i]);
  }
  return out;
}

function decodeRtfToText(rtf: string): string {
  const skippedDestinations = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'object',
    'datafield',
    'fldinst',
    'header',
    'footer',
    'headerl',
    'headerr',
    'headerf',
    'footerl',
    'footerr',
    'footerf',
    'listtable',
    'listoverridetable',
    'revtbl',
    'rsidtbl',
    'xmlnstbl',
    'themedata',
    'colorschememapping',
    'latentstyles',
    'datastore',
    'pnseclvl',
    'bkmkstart',
    'bkmkend',
  ]);

  const stack: Array<{ uc: number; skip: boolean }> = [];
  let uc = 1;
  let skip = false;
  let ignorable = false;
  let hexBuf = '';
  let out = '';

  const flushHex = () => {
    if (!hexBuf) return;
    const bytes: number[] = [];
    for (let i = 0; i < hexBuf.length; i += 2) {
      bytes.push(parseInt(hexBuf.slice(i, i + 2), 16));
    }
    out += decodeWin1252Buffer(Buffer.from(bytes));
    hexBuf = '';
  };

  let i = 0;
  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === '{') {
      flushHex();
      stack.push({ uc, skip });
      ignorable = false;
      i++;
      continue;
    }
    if (ch === '}') {
      flushHex();
      const prev = stack.pop();
      if (prev) {
        uc = prev.uc;
        skip = prev.skip;
      }
      ignorable = false;
      i++;
      continue;
    }
    if (ch === '\\') {
      i++;
      if (i >= rtf.length) break;
      const next = rtf[i];
      if (next === '*' && !skip) {
        ignorable = true;
        i++;
        continue;
      }
      if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          if (!skip) hexBuf += hex;
          i += 3;
          continue;
        }
      }
      flushHex();
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) out += next;
        i++;
        continue;
      }
      if (next === '~') {
        if (!skip) out += ' ';
        i++;
        continue;
      }
      if (next === '_' || next === '-') {
        if (!skip) out += '-';
        i++;
        continue;
      }
      if (next === '\r' || next === '\n') {
        if (!skip) out += '\n';
        i++;
        continue;
      }

      const match = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i));
      if (match) {
        const word = match[1];
        const param = match[2] !== undefined ? Number(match[2]) : null;
        i += match[0].length;

        if (ignorable || skippedDestinations.has(word)) {
          skip = true;
          ignorable = false;
          continue;
        }
        if (skip) continue;

        if (word === 'uc' && param !== null) {
          uc = Math.max(0, param);
        } else if (word === 'u' && param !== null) {
          const codePoint = param < 0 ? param + 65536 : param;
          out += String.fromCharCode(codePoint);
          let skippedChars = 0;
          while (skippedChars < uc && i < rtf.length) {
            if (rtf[i] === '\\' && rtf[i + 1] === "'") {
              i += 4;
            } else {
              i += 1;
            }
            skippedChars++;
          }
        } else if (word === 'par' || word === 'line') {
          out += '\n';
        } else if (word === 'tab') {
          out += '\t';
        } else if (word === 'emdash') {
          out += '—';
        } else if (word === 'endash') {
          out += '–';
        } else if (word === 'bullet') {
          out += '•';
        } else if (word === 'lquote') {
          out += '‘';
        } else if (word === 'rquote') {
          out += '’';
        } else if (word === 'ldblquote') {
          out += '“';
        } else if (word === 'rdblquote') {
          out += '”';
        }
        continue;
      }

      i++;
      continue;
    }

    flushHex();
    if (!skip && ch !== '\r' && ch !== '\n') {
      out += ch;
    }
    i++;
  }

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export async function extractLegacyWordText(buf: Buffer): Promise<{
  format: 'doc' | 'rtf' | 'docx';
  text: string;
}> {
  if (buf.subarray(0, 5).toString('ascii') === '{\\rtf') {
    const text = decodeRtfToText(buf.toString('latin1'));
    return { format: 'rtf', text: text || 'Document RTF vide.' };
  }

  const extractor = new WordExtractor();
  const extracted = await extractor.extract(buf);

  const parts = [
    extracted.getHeaders({ includeFooters: false })?.trim(),
    extracted.getBody()?.trim(),
    extracted.getTextboxes({ includeHeadersAndFooters: false })?.trim(),
    extracted.getFootnotes()?.trim(),
    extracted.getEndnotes()?.trim(),
    extracted.getFooters()?.trim(),
  ].filter((part): part is string => Boolean(part));

  const format = buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) ? 'docx' : 'doc';
  return {
    format,
    text: parts.join('\n\n') || 'Ce document Word ne contient aucun texte lisible.',
  };
}

function cleanPptRunText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u000b/g, '\n')
    .replace(/[\u0000-\u0008\u000c\u000e-\u001f]/g, '')
    .trim();
}

function readOleStreamBuffer(buf: Buffer, streamName: string): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const reader = new BufferReader(buf);
    const ole = new OleCompoundDoc(reader);
    ole
      .read()
      .then(() => {
        let stream: NodeJS.ReadableStream | null = null;
        try {
          stream = ole.stream(streamName);
        } catch {
          resolve(null);
          return;
        }
        if (!stream) {
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(chunk));
        stream.on('end', () => resolve(Buffer.concat(chunks)));
        stream.on('error', () => resolve(null));
      })
      .catch(() => resolve(null));
  });
}

function parsePptRecordsToSlides(streamBuf: Buffer): string[] {
  const slides: string[] = [];
  const looseRuns: string[] = [];

  const REC_SLIDE = 0x03ee;
  const REC_SLIDE_LIST_WITH_TEXT = 0x0ff0;
  const REC_TEXT_CHARS = 0x0fa0;
  const REC_TEXT_BYTES = 0x0fa8;
  const REC_SLIDE_PERSIST = 0x03f3;

  const walk = (start: number, end: number, currentSlideRuns: string[] | null, inSlideList: boolean) => {
    let offset = start;
    while (offset + 8 <= end) {
      const verAndInst = streamBuf.readUInt16LE(offset);
      const recVer = verAndInst & 0x000f;
      const recType = streamBuf.readUInt16LE(offset + 2);
      const recLen = streamBuf.readUInt32LE(offset + 4);
      const payloadStart = offset + 8;
      const payloadEnd = payloadStart + recLen;

      if (payloadEnd > end) {
        break;
      }

      if (recVer === 0x0f) {
        if (recType === REC_SLIDE) {
          const runs: string[] = [];
          walk(payloadStart, payloadEnd, runs, false);
          if (runs.length > 0) {
            slides.push(runs.join('\n\n'));
          }
        } else if (recType === REC_SLIDE_LIST_WITH_TEXT) {
          walk(payloadStart, payloadEnd, currentSlideRuns, true);
        } else {
          walk(payloadStart, payloadEnd, currentSlideRuns, inSlideList);
        }
      } else if (recType === REC_SLIDE_PERSIST && inSlideList) {
        // Starts a new slide entry inside SlideListWithText
        if (looseRuns.length > 0 && slides.length === 0) {
          slides.push(looseRuns.join('\n\n'));
          looseRuns.length = 0;
        }
      } else if (recType === REC_TEXT_CHARS && recLen > 0) {
        const text = cleanPptRunText(streamBuf.subarray(payloadStart, payloadEnd).toString('utf16le'));
        if (text) {
          if (currentSlideRuns) {
            currentSlideRuns.push(text);
          } else {
            looseRuns.push(text);
          }
        }
      } else if (recType === REC_TEXT_BYTES && recLen > 0) {
        const text = cleanPptRunText(decodeWin1252Buffer(streamBuf.subarray(payloadStart, payloadEnd)));
        if (text) {
          if (currentSlideRuns) {
            currentSlideRuns.push(text);
          } else {
            looseRuns.push(text);
          }
        }
      }

      offset = payloadEnd;
    }
  };

  walk(0, streamBuf.length, null, false);

  if (slides.length === 0 && looseRuns.length > 0) {
    return [looseRuns.join('\n\n')];
  }
  if (slides.length > 0 && looseRuns.length > 0 && slides.every((s) => !s)) {
    return [looseRuns.join('\n\n')];
  }
  return slides;
}

export async function extractLegacyPptSlides(buf: Buffer): Promise<string[]> {
  const pptStream = await readOleStreamBuffer(buf, 'PowerPoint Document');
  if (!pptStream || pptStream.length === 0) {
    return ['Impossible de lire le flux PowerPoint (.ppt) binaire. Utilisez le bouton Télécharger pour l’ouvrir localement.'];
  }

  const slides = parsePptRecordsToSlides(pptStream);
  if (slides.length === 0) {
    return ['Cette présentation PowerPoint (.ppt) ne contient aucun texte extractible (ou uniquement des images/graphiques).'];
  }
  return slides;
}
