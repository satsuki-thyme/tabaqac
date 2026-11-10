import * as fs from 'node:fs';
import * as path from 'node:path';

/** Each base is an existing directory, watched non-recursively with '*'. */
export function watchPlan(files: Iterable<string>): Map<string, Set<string>> {
    const plan = new Map<string, Set<string>>();
    const targetsToWatch = new Set<string>();
    for (const file of files) {
        targetsToWatch.add(path.resolve(file));
        const directory = path.dirname(path.resolve(file));
        if (directory !== path.dirname(directory)) { targetsToWatch.add(directory); }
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
        const targets = plan.get(base) ?? new Set<string>();
        targets.add(target);
        plan.set(base, targets);
    }
    return plan;
}
