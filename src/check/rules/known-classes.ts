/** `known-classes`: every prefixed class of the DOM exists in the map (docs/03 §3), and its position in the HTML. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Fix, Span } from '../../schema/diagnostics.js';
import { closest } from '../../util/text.js';
import { classFix, classPosition } from '../fixes.js';
import type { PageRef } from '../pages.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';

export function knownClasses(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  // known-classes: only against a compiled map (`vernis audit` has none, docs/04 §4).
  for (const u of program.input.compiled ? obs.probe!.unknown : []) {
    failures.push({
      ...base(obs),
      code: 'VRN403',
      item: { inScope: true, selector: u.selector },
      score: 0,
      measured: u.cls,
      expected: 'a class of vernis.map.json',
      message: () => {
        const near = closest(u.cls, program.known);
        return `Unknown class \`${u.cls}\` in ${obs.page.name}: no component, part or variant generates it.${near ? ` Did you mean \`${near}\`?` : ''}`;
      },
      fix: () => {
        const fix = unknownClassFix(obs.page, u.cls, program.known);
        return fix ? [{ fix }] : [];
      },
      hint: ' Declare it in the .vrn source, or remove it from the page.',
      cls: u.cls,
    });
  }
  return failures;
}

/** Position of an unknown class in the first page file that holds it. */
export function classSource(failures: readonly Failure[], cls: string, configDir: string): Span | undefined {
  for (const failure of failures) {
    const html = pageText(resolve(configDir, failure.page));
    const at = html === undefined ? undefined : classPosition(html, cls);
    if (at) return { file: failure.page, start: at, end: at };
  }
  return undefined;
}

function pageText(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

function unknownClassFix(page: PageRef, cls: string, known: readonly string[]): Fix | undefined {
  return page.file ? classFix(readFileSync(page.file, 'utf8'), page.name, cls, known) : undefined;
}
