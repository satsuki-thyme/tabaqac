import { getNodeValue, Node, parseTree, ParseError, printParseErrorCode } from 'jsonc-parser';

export type Settings = Record<string, unknown>;
export const fileNames = ['tabaqac.jsonc', 'tabaqac.json', 'tabaqa.json'] as const;
export const own = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);
export const isObject = (value: unknown): value is Settings => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isLanguage = (key: string): boolean => /^\[.*\]$/u.test(key);
export const emptySettings = (): Settings => Object.create(null) as Settings;

export function displaySource(source: string): string {
    if (!/^https?:/i.test(source)) { return source; }
    try {
        const url = new URL(source);
        return `${url.origin}${url.pathname}${url.search ? '?[redacted]' : ''}`;
    } catch { return '[invalid URL]'; }
}

export class ConfigError extends Error {
    constructor(public readonly source: string, detail: string) {
        super(`${displaySource(source)}: ${detail}`);
        this.name = 'ConfigError';
    }
}

function position(text: string, offset: number): string {
    const lines = text.slice(0, offset).split(/\r\n|\r|\n/);
    return `line ${lines.length}, column ${lines[lines.length - 1].length + 1}`;
}

function readObject(text: string, source: string): { value: Settings; tree: Node; bom: number } {
    const bom = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    const errors: ParseError[] = [];
    const tree = parseTree(text.slice(bom), errors, {
        disallowComments: false, allowTrailingComma: true, allowEmptyContent: false,
    });
    if (errors.length || !tree) {
        const details = errors.map(error => `${printParseErrorCode(error.error)} (${position(text, error.offset + bom)})`);
        throw new ConfigError(source, details.join('; ') || 'Expected an object');
    }
    const value: unknown = getNodeValue(tree);
    if (!isObject(value)) { throw new ConfigError(source, 'Expected an object, not null or an array'); }
    return { value, tree, bom };
}

export function parseObject(text: string, source: string): Settings {
    return readObject(text, source).value;
}

export function validateSettings(value: unknown, source: string): Settings {
    if (!isObject(value)) { throw new ConfigError(source, 'settings must be an object'); }
    for (const key of Object.keys(value)) {
        if (isLanguage(key) && !isObject(value[key])) {
            throw new ConfigError(source, `${key} must be an object`);
        }
    }
    return value;
}

export function parseSettings(text: string, source: string): Settings {
    const settings = validateSettings(parseObject(text, source), source);
    if (own(settings, '$schema')) {
        if (typeof settings.$schema !== 'string') { throw new ConfigError(source, '$schema must be a string'); }
        delete settings.$schema;
    }
    return settings;
}

export function parseConfig(text: string, source: string): {
    root: boolean;
    extends: string[];
    mergeObjects: ReadonlySet<string>;
    settings: Settings;
    warnings: string[];
} {
    const { value, tree, bom } = readObject(text, source);
    const extendsKeys = tree.children?.map(property => property.children![0]).filter(key => key.value === 'extends') ?? [];
    if (extendsKeys.length > 1) {
        throw new ConfigError(source, `Duplicate extends (${position(text, extendsKeys[1].offset + bom)}). Use a single extends array, for example "extends": ["./common.jsonc", "./editor.jsonc"]`);
    }
    if (own(value, 'root') && typeof value.root !== 'boolean') { throw new ConfigError(source, 'root must be boolean'); }
    const references: unknown[] = Array.isArray(value.extends) ? value.extends : own(value, 'extends') ? [value.extends] : [];
    const sources = references.map((reference, index) => {
        if (typeof reference !== 'string' || !reference.trim()) {
            const name = Array.isArray(value.extends) ? `extends[${index}]` : 'extends';
            throw new ConfigError(source, `${name} must be a nonempty string`);
        }
        return reference;
    });
    const mergeObjects = new Set<string>();
    if (own(value, 'mergeObjects')) {
        if (!Array.isArray(value.mergeObjects)) { throw new ConfigError(source, 'mergeObjects must be an array of setting keys'); }
        for (const [index, key] of value.mergeObjects.entries()) {
            if (typeof key !== 'string' || !key || /\s/u.test(key) || isLanguage(key)) {
                throw new ConfigError(source, `mergeObjects[${index}] must be an exact non-language setting key without whitespace`);
            }
            mergeObjects.add(key);
        }
    }
    if (own(value, '$schema') && typeof value.$schema !== 'string') { throw new ConfigError(source, '$schema must be a string'); }
    return {
        root: value.root === true,
        extends: sources,
        mergeObjects,
        settings: own(value, 'settings') ? validateSettings(value.settings, source) : emptySettings(),
        warnings: Object.keys(value).filter(key => !['root', 'extends', 'mergeObjects', 'settings', '$schema'].includes(key))
            .map(key => `${displaySource(source)}: ignored unknown field ${key}`),
    };
}

/** First argument wins. Language blocks and opted-in objects merge their immediate entries. */
export function mergeSettings(high: Settings, low: Settings, mergeObjects?: ReadonlySet<string>): Settings {
    const result = Object.assign(emptySettings(), low, high);
    for (const key of Object.keys(result)) {
        const lower = own(low, key) ? low[key] : undefined;
        const higher = own(high, key) ? high[key] : undefined;
        if (isLanguage(key) || (mergeObjects?.has(key) && isObject(lower) && isObject(higher))) {
            result[key] = Object.assign(emptySettings(), lower, higher);
        }
    }
    return result;
}
