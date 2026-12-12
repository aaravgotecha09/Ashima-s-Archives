import type { DigitalFormat } from '../domain/types';

export function detectFormat(name: string): DigitalFormat | null {
  const n = name.toLowerCase();
  if (n.endsWith('.epub')) return 'epub';
  if (n.endsWith('.pdf')) return 'pdf';
  return null;
}

export function titleFromFileName(name: string): string {
  const base = name.replace(/\.(epub|pdf)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  return base || 'Untitled';
}
