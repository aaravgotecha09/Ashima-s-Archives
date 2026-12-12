import type { ReaderTheme } from '../domain/types';

export const READER_COLOURS: Record<ReaderTheme, { bg: string; fg: string; bar: string; muted: string; accent: string }> = {
  light: { bg: '#fbf6ea', fg: '#2b2118', bar: '#efe5d0', muted: '#74644f', accent: '#8a3b2a' },
  sepia: { bg: '#f1e4c8', fg: '#4a3826', bar: '#e4d3ae', muted: '#7a6548', accent: '#8a3b2a' },
  amoled: { bg: '#000000', fg: '#c9c1b0', bar: '#0d0d0d', muted: '#8f8878', accent: '#d4a64a' },
  dark: { bg: '#14110e', fg: '#d9cdb8', bar: '#211b15', muted: '#a09580', accent: '#d4a64a' },
};
