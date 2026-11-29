import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ConfigError, emptySettings, fileNames, mergeSettings, parseConfig, parseSettings, Settings } from './config';
import { fetchSettings } from './https-loader';
import { addPath, pathKey } from './path-identity';

export interface LoadTrace {
    files: Set<string>;
    selected: string[];
    shadowed: string[];
    references: string[];
    warnings: string[];
}
export const newTrace = (): LoadTrace => ({ files: new Set(), selected: [], shadowed: [], references: [], warnings: [] });
export interface LoadedConfig { settings: Settings; trace: LoadTrace; parentOnly: boolean; }
export interface LoadOptions {
    signal?: AbortSignal;
    remote?: (url: string, signal?: AbortSignal) => Promise<string>;
    onDependency?: (files: Set<string>) => void;
}

export async function exists(file: string): Promise<boolean> {
    try { await fs.stat(file); return true; }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') { return false; }
        throw new ConfigError(file, `Cannot inspect file (${(error as NodeJS.ErrnoException).code ?? 'I/O error'})`);
    }
}

async function read(file: string): Promise<string> {
    try { return await fs.readFile(file, 'utf8'); }
    catch (error) { throw new ConfigError(file, `Cannot read file (${(error as NodeJS.ErrnoException).code ?? 'I/O error'})`); }
}

/** Resolve real targets without turning a comparison key into an I/O path. */
export async function canonical(file: string): Promise<string> {
    file = path.resolve(file);
    let result: string;
    try { result = await fs.realpath(file); }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') { throw new ConfigError(file, 'Cannot resolve path'); }
        const parent = path.dirname(file);
        result = parent === file ? file : path.join(await canonical(parent), path.basename(file));
    }
    return result;
}

export function resolveReference(reference: string, base: string): { kind: 'url' | 'file'; value: string } {
    if (/^[a-z][a-z\d+.-]*:/i.test(reference) && !/^[a-z]:[\\/]/i.test(reference)) {
        let url: URL;
        try { url = new URL(reference); } catch { throw new ConfigError(reference, 'Invalid URL'); }
        if (url.protocol !== 'https:') { throw new ConfigError(reference, 'Only HTTPS URLs are supported'); }
        if (!/\.jsonc?$/.test(url.pathname)) { throw new ConfigError(reference, 'URL pathname must end in .json or .jsonc'); }
        return { kind: 'url', value: url.href };
    }
    const normalized = reference.replace(/\\/g, '/');
    if (!/\.jsonc?$/.test(normalized)) { throw new ConfigError(reference, 'Path must end in .json or .jsonc'); }
    return { kind: 'file', value: path.resolve(base, normalized) };
}

export async function loadConfig(folder: string, output: string, trace = newTrace(), options: LoadOptions = {}): Promise<LoadedConfig> {
    const start = path.resolve(folder);
    let directory = start;
    let settings = emptySettings();
    let local = false;
    // Register synchronously, before any failing/awaited filesystem operation.
    const add = (file: string) => { addPath(trace.files, file); options.onDependency?.(trace.files); };
    while (true) {
        if (options.signal?.aborted) { throw new ConfigError(directory, 'Read cancelled'); }
        const candidates = fileNames.map(name => path.join(directory, '.vscode', name));
        candidates.forEach(add);
        const present: string[] = [];
        for (const candidate of candidates) { if (await exists(candidate)) { present.push(candidate); } }
        if (present.length) {
            const selected = present[0];
            trace.selected.push(selected);
            trace.shadowed.push(...present.slice(1));
            if (directory === start) { local = true; }
            const config = parseConfig(await read(selected), selected);
            trace.warnings.push(...config.warnings);
            let current = config.settings;
            if (config.extends !== undefined) {
                try {
                    const reference = resolveReference(config.extends, path.dirname(selected));
                    trace.references.push(reference.value);
                    let text: string;
                    if (reference.kind === 'url') {
                        text = await (options.remote ?? fetchSettings)(reference.value, options.signal);
                    } else {
                        add(reference.value); // Keep missing/failed references watched for recovery.
                        const resolved = await canonical(reference.value);
                        add(resolved);
                        if (pathKey(resolved) === pathKey(await canonical(output))) { throw new ConfigError(reference.value, 'extends cannot refer to the output settings file'); }
                        text = await read(reference.value);
                    }
                    current = mergeSettings(current, parseSettings(text, reference.value));
                } catch (error) {
                    throw new ConfigError(selected, error instanceof ConfigError ? error.message : 'Failed to load extends');
                }
            }
            settings = mergeSettings(settings, current);
            if (config.root) { break; }
        }
        const parent = path.dirname(directory);
        if (parent === directory) { break; }
        directory = parent;
    }
    return { settings, trace, parentOnly: !local && trace.selected.length > 0 };
}
