import type { Declaration, ThemeNode } from '../parser/ast.js';
import { matchDeclaration } from '../resolve/validate.js';
import { hexColor, type Color } from './color.js';

/** Theme parameters of creation mode (docs/02 §9), with defaults applied. */
export interface ThemeParams {
  /** Hue of the grays, and of the accent without `accent`. */
  hue: number;
  /** Brand color (`accent #0b6e4f`): the accent fill, kept as is whenever a text is readable on it. */
  accent?: Color;
  mood: Mood;
  contrast: 'AA' | 'AAA';
  scale: number;
  /** Size of text `m`, in px. */
  basePx: number;
  density: 'compact' | 'comfy' | 'airy';
  radius: 'sharp' | 'soft' | 'round';
  fonts: { body: FontChoice; display?: FontChoice; mono?: FontChoice };
  scheme: 'light' | 'dark' | 'auto';
}

export type Mood = 'neutral' | 'warm' | 'cool' | 'vivid' | 'muted';
/** `system`, `serif`, or a font family name. */
export type FontChoice = { system: true } | { serif: true } | { name: string };

export const DEFAULT_THEME: ThemeParams = {
  hue: 250,
  mood: 'neutral',
  contrast: 'AA',
  scale: 1.25,
  basePx: 16,
  density: 'comfy',
  radius: 'soft',
  fonts: { body: { system: true } },
  scheme: 'auto',
};

/**
 * Reads the parameters of a `theme { }` block. A declaration that does not match the schema has
 * already been reported (VRN300) and is ignored here; anything missing takes its default (D-011).
 */
export function themeParams(node: ThemeNode | undefined): ThemeParams {
  const params: ThemeParams = { ...DEFAULT_THEME, fonts: { ...DEFAULT_THEME.fonts } };
  if (!node) return params;
  for (const item of node.body.items) {
    if (item.type !== 'declaration' || !matchDeclaration(item, 'theme')) continue;
    const first = firstText(item);
    switch (item.keyword) {
      case 'hue':
        params.hue = Number(first);
        break;
      case 'accent':
        params.accent = hexColor(first);
        break;
      case 'mood':
        params.mood = first as Mood;
        break;
      case 'contrast':
        params.contrast = first as 'AA' | 'AAA';
        break;
      case 'scale':
        params.scale = Number(first);
        break;
      case 'base':
        params.basePx = lengthToPx(first);
        break;
      case 'density':
        params.density = first as ThemeParams['density'];
        break;
      case 'radius':
        params.radius = first as ThemeParams['radius'];
        break;
      case 'scheme':
        params.scheme = first as ThemeParams['scheme'];
        break;
      case 'fonts':
        params.fonts = readFonts(item, params.fonts);
        break;
    }
  }
  // The grays follow the brand color, unless `hue` says otherwise or the brand has no hue.
  const ownHue = node.body.items.some((item) => item.type === 'declaration' && item.keyword === 'hue');
  if (params.accent && params.accent.c > 0 && !ownHue) params.hue = Math.round(params.accent.h);
  return params;
}

function firstText(decl: Declaration): string {
  const arg = decl.args[0];
  return arg && arg.kind !== 'BLOCK' ? arg.text : '';
}

/** `16px` → 16, `1.125rem` → 18 (1rem = 16px). */
function lengthToPx(text: string): number {
  const value = Number.parseFloat(text);
  return text.endsWith('rem') ? value * 16 : value;
}

function readFonts(decl: Declaration, current: ThemeParams['fonts']): ThemeParams['fonts'] {
  const fonts = { ...current };
  const block = decl.args[0];
  if (!block || block.kind !== 'BLOCK') return fonts;
  for (const item of block.block.items) {
    if (item.type !== 'declaration') continue;
    const arg = item.args[0];
    if (!arg || arg.kind === 'BLOCK') continue;
    const choice: FontChoice = arg.kind === 'STRING' ? { name: arg.text } : arg.text === 'serif' ? { serif: true } : { system: true };
    if (item.keyword === 'body' || item.keyword === 'display' || item.keyword === 'mono') fonts[item.keyword] = choice;
  }
  return fonts;
}
