/** File access of the CLI: a failure carries what was attempted and where, for a VRN900 (A-011, D-070). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const REASONS: Record<string, string> = {
  EISDIR: 'it is a folder, not a file',
  EACCES: 'permission denied',
  EPERM: 'permission denied',
  EEXIST: 'a file with this name is in the way',
  ENOTDIR: 'a file is in the way of its folder',
  ENOSPC: 'the disk is full',
  EROFS: 'the disk is read-only',
};

export class IoError extends Error {
  constructor(
    readonly action: 'read' | 'write' | 'create',
    readonly path: string,
    cause: unknown,
  ) {
    const code = (cause as NodeJS.ErrnoException).code;
    super((code && REASONS[code]) || (cause instanceof Error ? cause.message : String(cause)));
  }
}

function attempt<T>(action: IoError['action'], path: string, run: () => T): T {
  try {
    return run();
  } catch (error) {
    throw new IoError(action, path, error);
  }
}

/** The text of a file, or undefined when nothing has this path. */
export const readText = (path: string): string | undefined => (existsSync(path) ? attempt('read', path, () => readFileSync(path, 'utf8')) : undefined);

export const createDir = (path: string): void => void attempt('create', path, () => mkdirSync(path, { recursive: true }));

/** Writes a file, and its folder when it is missing. */
export function writeText(path: string, text: string): void {
  createDir(dirname(path));
  attempt('write', path, () => writeFileSync(path, text));
}
