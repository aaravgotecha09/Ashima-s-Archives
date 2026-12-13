import type { Theme } from './themes';
import type { AppSettings } from '../domain/types';

export const WOODS = {
  walnut: { name: 'Walnut', wood: '#6b4226', woodLight: '#8a5a37', woodDark: '#3e2615' },
  oak: { name: 'Oak', wood: '#a77b4b', woodLight: '#c79a62', woodDark: '#6b4d2a' },
  cherry: { name: 'Cherry', wood: '#7b3b2b', woodLight: '#9c5340', woodDark: '#4a2018' },
  ebony: { name: 'Ebony', wood: '#2a2523', woodLight: '#443c38', woodDark: '#141110' },
  pine: { name: 'Pine', wood: '#c9a26a', woodLight: '#e0bc86', woodDark: '#8d6d40' },
} as const;
export type WoodKey = keyof typeof WOODS;

export const WALLPAPERS = { plain: 'Plain', stripes: 'Stripes', dots: 'Dots', panel: 'Panelled' } as const;
export type WallpaperKey = keyof typeof WALLPAPERS;

export const LIGHTING = {
  warm: { name: 'Warm lamp', glow: '#ffb85c', strength: 1 },
  candle: { name: 'Candlelight', glow: '#ff9a3c', strength: 1.3 },
  moon: { name: 'Moonlight', glow: '#9db8ff', strength: 1 },
  dim: { name: 'Dimmed', glow: '#ffd9a0', strength: 0.45 },
} as const;
export type LightingKey = keyof typeof LIGHTING;

export interface ShelfPalette {
  wood: string; woodLight: string; woodDark: string; wall: string; glow: string; glowStrength: number; wallpaper: WallpaperKey;
}

/** 'auto' wood follows the app theme; otherwise the chosen wood replaces it. */
export function shelfPalette(theme: Theme, s: Pick<AppSettings, 'woodType' | 'wallpaper' | 'lighting'>): ShelfPalette {
  const w = s.woodType === 'auto' ? theme : WOODS[s.woodType];
  const l = LIGHTING[s.lighting];
  return {
    wood: w.wood, woodLight: w.woodLight, woodDark: w.woodDark, wall: theme.wall,
    glow: l.glow, glowStrength: l.strength, wallpaper: s.wallpaper,
  };
}
