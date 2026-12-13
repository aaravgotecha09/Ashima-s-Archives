import type { ThemeKey } from '../domain/types';

export interface Theme {
  key: ThemeKey;
  name: string;
  bg: string;          // app background
  wall: string;        // library back wall
  wood: string;        // shelf board
  woodLight: string;
  woodDark: string;
  panel: string;       // cards / sheets
  panelAlt: string;
  text: string;
  textMuted: string;
  accent: string;      // brass / gold
  accentText: string;  // text on accent
  danger: string;
  glow: string;        // lamp colour
  spines: string[];    // spine colour palette
  statusBar: 'light-content' | 'dark-content';
}

export const THEMES: Record<ThemeKey, Theme> = {
  walnut: {
    key: 'walnut', name: 'Walnut Library',
    bg: '#1c120b', wall: '#2a1a10', wood: '#6b4226', woodLight: '#8a5a37', woodDark: '#3e2615',
    panel: '#2f2016', panelAlt: '#3a281b', text: '#f3e6d2', textMuted: '#b8a285',
    accent: '#d4a64a', accentText: '#2a1a10', danger: '#d9634f', glow: '#ffb85c',
    spines: ['#7a2e2e', '#2e4a3a', '#2f3e5c', '#8a6a2a', '#4a2f5a', '#5c3a24', '#244f52', '#6b3140', '#3d4a28', '#8a4a2a'],
    statusBar: 'light-content',
  },
  midnight: {
    key: 'midnight', name: 'Midnight Archive',
    bg: '#0b0f1a', wall: '#121a2b', wood: '#2b3550', woodLight: '#3d4a6c', woodDark: '#171e31',
    panel: '#141c2e', panelAlt: '#1b253b', text: '#e6ecf7', textMuted: '#8d9bb8',
    accent: '#7fb0ff', accentText: '#0b0f1a', danger: '#ff7a7a', glow: '#8fb8ff',
    spines: ['#5a2a4a', '#1f4a5a', '#3a3a6a', '#6a4a2a', '#2a5a4a', '#6a2a3a', '#4a4a2a', '#2a3a6a', '#5a3a5a', '#2a5a6a'],
    statusBar: 'light-content',
  },
  paper: {
    key: 'paper', name: 'Paper & Ink',
    bg: '#f4ecdc', wall: '#e9dfc9', wood: '#b88a5a', woodLight: '#cfa573', woodDark: '#8a6238',
    panel: '#fbf6ea', panelAlt: '#efe5d0', text: '#2b2118', textMuted: '#74644f',
    accent: '#8a3b2a', accentText: '#fbf6ea', danger: '#b3261e', glow: '#ffd89a',
    spines: ['#8a3b2a', '#3f5d4a', '#41567a', '#a07a2e', '#6b4a7a', '#7a5233', '#2f6366', '#8a4455', '#58673a', '#a05a33'],
    statusBar: 'dark-content',
  },
};

/** Stable hash so a book always gets the same spine look. */
export function hashStr(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
