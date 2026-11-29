import { editSettingValue } from './jsonc-edit';

/** Retained module entry point; handles language blocks and ordinary settings. */
export const editLanguageBlock = editSettingValue;

export interface EditableDocument {
    isDirty: boolean;
    version: number;
    getText(): string;
    save(): PromiseLike<boolean>;
}

/** Version and text guards prevent saving a pre-existing or observed concurrent edit. */
export async function saveLanguageEdit(document: EditableDocument, block: string, value: unknown, workspaceFile: boolean,
    apply: (before: string, after: string) => PromiseLike<boolean>, readDisk?: () => Promise<string>): Promise<void> {
    if (document.isDirty) { throw new Error('Unsaved edits in output; save or discard them yourself'); }
    const version = document.version;
    const before = document.getText();
    if (readDisk && await readDisk() !== before) { throw new Error('Output changed on disk; reload before applying settings'); }
    const after = editLanguageBlock(before, block, value, workspaceFile);
    if (before === after) { return; }
    if (document.version !== version || document.isDirty) { throw new Error('Output changed while preparing settings edit'); }
    if (!await apply(before, after)) { throw new Error('VS Code refused settings edit'); }
    if (document.version !== version + 1 || document.getText() !== after) {
        throw new Error('Concurrent edit detected; output left unsaved for review');
    }
    if (readDisk && await readDisk() !== before) { throw new Error('Output changed on disk during edit; output left unsaved for review'); }
    if (document.version !== version + 1 || document.getText() !== after) {
        throw new Error('Concurrent edit detected before save; output left unsaved for review');
    }
    if (!await document.save()) { throw new Error('Could not save settings'); }
    if (readDisk && await readDisk() !== after) { throw new Error('Output changed on disk while saving; review required'); }
    if (document.isDirty || document.getText() !== after) { throw new Error('Output changed while saving settings; review required'); }
}
