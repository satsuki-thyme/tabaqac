import { applyEdits, modify } from 'jsonc-parser';
import { isObject, own, parseObject, Settings } from './config';
import { equivalent } from './settings-apply';

/** Edit individual language properties, retaining comments around unrelated keys. */
export function editLanguageBlock(text: string, block: string, value: unknown, workspaceFile: boolean): string {
    const root = parseObject(text, 'output settings');
    const settings = workspaceFile ? (isObject(root.settings) ? root.settings : {}) : root;
    const before = isObject(settings[block]) ? settings[block] as Settings : {};
    const after = isObject(value) ? value : {};
    const prefix = workspaceFile ? ['settings', block] : [block];
    const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: text.includes('\r\n') ? '\r\n' : '\n' } };
    let updated = text;
    if (value === undefined) { return applyEdits(text, modify(text, prefix, undefined, options)); }
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const next = own(after, key) ? after[key] : undefined;
        if (!equivalent(before[key], next)) { updated = applyEdits(updated, modify(updated, [...prefix, key], next, options)); }
    }
    if (!own(settings, block) && !Object.keys(after).length) { updated = applyEdits(updated, modify(updated, prefix, {}, options)); }
    return updated;
}

export interface EditableDocument {
    isDirty: boolean;
    version: number;
    getText(): string;
    save(): PromiseLike<boolean>;
}

/** Version and text guards prevent saving a pre-existing or observed concurrent edit. */
export async function saveLanguageEdit(document: EditableDocument, block: string, value: unknown, workspaceFile: boolean,
    apply: (before: string, after: string) => PromiseLike<boolean>): Promise<void> {
    if (document.isDirty) { throw new Error('Unsaved edits in output; save or discard them yourself'); }
    const version = document.version;
    const before = document.getText();
    const after = editLanguageBlock(before, block, value, workspaceFile);
    if (before === after) { return; }
    if (document.version !== version || document.isDirty) { throw new Error('Output changed while preparing language edit'); }
    if (!await apply(before, after)) { throw new Error('VS Code refused language edit'); }
    if (document.version !== version + 1 || document.getText() !== after) {
        throw new Error('Concurrent edit detected; output left unsaved for review');
    }
    if (!await document.save()) { throw new Error('Could not save language settings'); }
    if (document.isDirty || document.getText() !== after) { throw new Error('Output changed while saving language settings; review required'); }
}
