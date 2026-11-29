import * as fs from 'node:fs';
import * as path from 'node:path';
import { addPath, pathKey } from './path-identity';

/** Each base is an existing directory, watched non-recursively with '*'. */
export function watchPlan(files: Iterable<string>): Map<string, Set<string>> {
    const plan = new Map<string, Set<string>>();
    const targetsToWatch = new Set<string>();
    const bases = new Map<string, string>();
    for (const file of files) {
        addPath(targetsToWatch, file);
        const directory = path.dirname(path.resolve(file));
        if (directory !== path.dirname(directory)) { addPath(targetsToWatch, directory); }
    }
    for (const file of targetsToWatch) {
        let target = file;
        let base = path.dirname(target);
        while (true) {
            try { if (fs.statSync(base).isDirectory()) { break; } } catch { /* Watch the nearest accessible ancestor. */ }
            const parent = path.dirname(base);
            if (parent === base) { break; }
            target = base;
            base = parent;
        }
        const key = pathKey(base);
        const spelling = bases.get(key) ?? base;
        bases.set(key, spelling);
        const targets = plan.get(spelling) ?? new Set<string>();
        addPath(targets, target);
        plan.set(spelling, targets);
    }
    return plan;
}
