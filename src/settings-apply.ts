import { isDeepStrictEqual } from 'node:util';
import { emptySettings, isLanguage, isObject, Settings } from './config';

// JSON values are equal independent of null/object prototypes created by the parser.
export const equivalent = (a: unknown, b: unknown): boolean => a === undefined || b === undefined
    ? a === b : isDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));

export interface SettingsTarget {
    preflight(): Promise<void>;
    pendingEdits?(): boolean;
    registered(key: string): boolean;
    workspaceValue(key: string): unknown;
    update(key: string, value: unknown, expected?: unknown): PromiseLike<void>;
}
export class ApplyError extends Error {
    constructor(public readonly key: string, public readonly restored: string[], public readonly unrestored: string[], cause: unknown) {
        super(`Failed to apply ${key}: ${cause instanceof Error ? cause.message : 'update failed'}. Restored: ${restored.join(', ') || 'none'}; not restored: ${unrestored.join(', ') || 'none'}. Automatic retries stopped; review settings, then run tabaqac.reload.`);
    }
}

export async function applySettings(settings: Settings, target: SettingsTarget, current: () => boolean = () => true): Promise<boolean> {
    const entries = Object.entries(settings);
    if (!entries.length || !current()) { return false; }
    await target.preflight();
    const plan = entries.map(([key, value]) => {
        const keys = isLanguage(key) ? Object.keys(value as Settings) : [key];
        for (const name of keys) { if (!target.registered(name)) { throw new Error(`Unregistered setting: ${name} (${key})`); } }
        const before = target.workspaceValue(key);
        const after = isLanguage(key) ? Object.assign(emptySettings(), isObject(before) ? before : {}, value) : value;
        return { key, before, after };
    }).filter(entry => !equivalent(entry.before, entry.after));
    if (!current()) { return false; }
    const written: typeof plan = [];
    let active = '';
    try {
        for (const entry of plan) {
            active = entry.key;
            if (!current()) { throw new Error('Source changed or extension stopped during apply'); }
            await target.preflight();
            if (!current()) { throw new Error('Extension stopped during preflight'); }
            if (!equivalent(target.workspaceValue(entry.key), entry.before)) { throw new Error('Workspace value changed concurrently'); }
            // Include the attempted key: an API may reject after a partial write.
            written.push(entry);
            await target.update(entry.key, entry.after, entry.before);
            if (!equivalent(target.workspaceValue(entry.key), entry.after)) { throw new Error('Applied value could not be verified'); }
        }
    } catch (error) {
        const restored: string[] = [];
        const unrestored: string[] = [];
        for (const entry of written.reverse()) {
            if (target.pendingEdits?.()) { unrestored.push(entry.key); continue; }
            if (equivalent(target.workspaceValue(entry.key), entry.before)) { continue; }
            if (!equivalent(target.workspaceValue(entry.key), entry.after)) { unrestored.push(entry.key); continue; }
            try {
                await target.preflight();
                if (!equivalent(target.workspaceValue(entry.key), entry.after)) { throw new Error('Workspace value changed during rollback'); }
                await target.update(entry.key, entry.before, entry.after);
                if (!equivalent(target.workspaceValue(entry.key), entry.before)) { throw new Error('Rollback value mismatch'); }
                restored.push(entry.key);
            } catch { unrestored.push(entry.key); }
        }
        throw new ApplyError(active, restored, unrestored, error);
    }
    return true;
}
