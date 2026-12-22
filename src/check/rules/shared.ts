/** Helpers shared by the render rules. */

export const NO_OWN_CLASS = ' The element has no class of its own: give it a part (or a component class) so that a fix can target it.';

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}
