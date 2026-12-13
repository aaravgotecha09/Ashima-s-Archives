import { errorCodes, isErrorWithCode, keepLocalCopy, pick } from '@react-native-documents/picker';
import * as repo from '../db/repo';
import type { SqlExecutor } from '../db/types';
import { detectFormat, titleFromFileName } from './names';

export interface ImportSummary {
  added: string[];
  skipped: string[]; // unsupported type or duplicate
  failed: string[];
  cancelled: boolean;
}

/** Lets the user pick EPUB/PDF files, copies them into app-private storage, and adds them to the library. */
export async function importBooks(db: SqlExecutor, existingTitles: string[]): Promise<ImportSummary> {
  const summary: ImportSummary = { added: [], skipped: [], failed: [], cancelled: false };
  let picked;
  try {
    picked = await pick({
      allowMultiSelection: true,
      // Some Android providers label EPUBs as octet-stream, so we also filter by extension below.
      type: ['application/epub+zip', 'application/pdf', 'application/octet-stream'],
    });
  } catch (e) {
    if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) {
      summary.cancelled = true;
      return summary;
    }
    throw e;
  }

  const seen = new Set(existingTitles.map(t => t.toLowerCase()));
  const stamp = Date.now();
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i];
    const name = f.name ?? 'book';
    const format = detectFormat(name);
    const title = titleFromFileName(name);
    if (!format || seen.has(`${title}|${format}`.toLowerCase()) || seen.has(title.toLowerCase())) {
      summary.skipped.push(name);
      continue;
    }
    try {
      const [copy] = await keepLocalCopy({
        files: [{ uri: f.uri, fileName: `${stamp}_${i}.${format}` }],
        destination: 'documentDirectory',
      });
      if (copy.status !== 'success') {
        summary.failed.push(name);
        continue;
      }
      await repo.addBook(db, { title, format, filePath: copy.localUri });
      seen.add(title.toLowerCase());
      summary.added.push(title);
    } catch {
      summary.failed.push(name);
    }
  }
  return summary;
}
