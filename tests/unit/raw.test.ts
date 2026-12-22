import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';

/** Codes of the rules on `raw` (VRN401, VRN405, VRN408) for the raw block of an interactive component (A-007). */
const codes = (raw: string): string[] =>
  build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => `button {\n  interactive\n  raw { ${raw} }\n}\n` })
    .diagnostics.map((d) => d.code)
    .filter((code) => code !== 'VRN406');

describe('rules on raw blocks', () => {
  it.each([
    'OUTLINE: NONE;',
    'outline: 2px solid transparent !important;',
    'outline-color: rgb(0 0 0 / 0);',
    'outline-width: 0px;',
    'o\\75tline: none;',
    'all: unset;',
    '&:focus-visible { outline: unset; }',
    'outline: red;',
    'outline: 2px;',
    'outline: 2px var(--v-accent);',
  ])('sees that `%s` removes the focus ring', (raw) => expect(codes(raw)).toEqual(['VRN405']));

  it.each(['outline: var(--x);', 'outline: 2px var(--style) red;', 'outline-style: var(--x);', 'outline-width: var(--x, 2px);'])('warns that `%s` may remove the focus ring (A-028)', (raw) => expect(codes(raw)).toEqual(['VRN408']));

  it.each(['outline: 2px solid var(--brand);', 'outline-color: var(--brand);', 'outline: revert-layer;', 'outline: 3px solid red;', 'outline-color: rgb(0 0 0 / 0.8);', 'all: revert-layer;', 'background: url("data:image/svg+xml;outline:none")', '/* outline: none; */ color: inherit;'])(
    'accepts `%s`',
    (raw) => expect(codes(raw)).toEqual([]),
  );

  it.each([
    'TRANSITION: all 9s;',
    'animation: spin 2s infinite; @media (prefers-reduced-motion: reduce) { }',
    'animation: spin 2s infinite; @media (prefers-reduced-motion: reduce) { transition: none; }',
    'transition: opacity 1s !important; @media (prefers-reduced-motion: reduce) { transition: none; }',
    '@media (prefers-reduced-motion: reduce) { transition: none; } transition: opacity 1s;',
    '&:hover { transition: opacity 1s; } @media (prefers-reduced-motion: reduce) { transition: none; }',
    'transition: opacity 1s; @media (prefers-reduced-motion: reduce) and (min-width: 900px) { transition: none; }',
  ])('sees that `%s` keeps moving under reduced motion', (raw) => expect(codes(raw)).toEqual(['VRN401']));

  it.each([
    'transition: none;',
    'transition: opacity 0s;',
    'transition: opacity 1s; @media (prefers-reduced-motion: reduce) { transition: none; }',
    'animation: spin 2s infinite; @media (prefers-reduced-motion: REDUCE) { animation-duration: 0.01ms !important; }',
    '&:hover { transition: opacity 1s; } @media (prefers-reduced-motion: reduce) { &:hover { transition: none; } }',
    '@media (prefers-reduced-motion: no-preference) { transition: opacity 1s; }',
  ])('accepts `%s`', (raw) => expect(codes(raw)).toEqual([]));
});
