import * as path from 'node:path';

/** Comparison key only: never use the folded spelling for filesystem I/O.
 * This preserves the existing default-Windows policy; per-directory case-sensitive
 * Windows paths are not supported. POSIX paths retain their case.
 */
export function pathKey(file: string): string {
    const absolute = path.resolve(file);
    return process.platform === 'win32' ? absolute.toLowerCase() : absolute;
}

/** Keep the first absolute spelling, including missing paths and symlink aliases. */
export function addPath(files: Set<string>, file: string): void {
    const absolute = path.resolve(file);
    const key = pathKey(absolute);
    if (![...files].some(existing => pathKey(existing) === key)) { files.add(absolute); }
}
