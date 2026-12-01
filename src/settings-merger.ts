import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { existsSync, readFileSync, realpathSync, renameSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import * as vscode from 'vscode';
import { ConfigError, displaySource, emptySettings, isObject, parseObject, Settings } from './config';
import { exists, loadConfig, newTrace } from './config-loader';
import { applySettings, ApplyError, equivalent, SettingsTarget } from './settings-apply';
import { ReloadQueue } from './reload-queue';
import { watchPlan } from './watch-plan';
import { saveLanguageEdit } from './language-edit';
import { editSettingValue } from './jsonc-edit';
import { pathKey } from './path-identity';

export const originalExtensionId = 'KalimahApps.tabaqa';
export const hasOriginalExtension = (): boolean => vscode.extensions.getExtension(originalExtensionId) !== undefined;

/** Patch a UTF-8 BOM file without changing an open editor's encoding. */
async function saveBomEdit(file: string, before: string, after: string, pendingEdits: () => boolean): Promise<void> {
    const resolved = await fs.realpath(file);
    const original = await fs.stat(resolved);
    const temporary = path.join(path.dirname(resolved), '.' + path.basename(resolved) + '.' + randomUUID() + '.tmp');
    const handle = await fs.open(temporary, 'wx', original.mode);
    try {
        try { await handle.writeFile(after, 'utf8'); }
        finally { await handle.close(); }
        for (let retry = 0;; retry++) {
            const current = statSync(resolved);
            if (pendingEdits() || pathKey(resolved) !== pathKey(realpathSync(file)) || original.dev !== current.dev ||
                    original.ino !== current.ino || !readFileSync(resolved).equals(Buffer.from(before))) {
                throw new ConfigError(file, 'Output changed before saving the UTF-8 BOM file');
            }
            try {
                renameSync(temporary, resolved);
                break;
            } catch (error) {
                // VS Code can still have the file open while processing a preceding save on Windows.
                const code = (error as NodeJS.ErrnoException).code;
                if (process.platform !== 'win32' || retry >= 4 || (code !== 'EPERM' && code !== 'EBUSY')) { throw error; }
                await new Promise(resolve => setTimeout(resolve, 50 * (retry + 1)));
            }
        }
        if (!readFileSync(resolved).equals(Buffer.from(after))) {
            throw new ConfigError(file, 'Saved UTF-8 BOM file could not be verified');
        }
    } finally { await fs.rm(temporary, {force:true}); }
}

export class SettingsMerger implements vscode.Disposable {
    finalSettings: Settings = emptySettings();
    tabaqaFiles: string[] = [];
    private started = false;
    private disposed = false;
    private halted = false;
    private consentKey?: string;
    private consent = false;
    private lastMessage?: string;
    private watched = new Map<string, { watcher: vscode.FileSystemWatcher; targets: Set<string> }>();
    private dependencies = new Set<string>();
    private lifetime: vscode.Disposable[] = [];
    private readonly queue: ReloadQueue;
    private readonly output: vscode.OutputChannel;

    constructor(readonly folderPath: string, output?: vscode.OutputChannel) {
        // No reads, writes or watchers in the constructor.
        this.output = output ?? vscode.window.createOutputChannel('tabaqac');
        if (!output) { this.lifetime.push(this.output); }
        this.queue = new ReloadQueue((current, signal) => this.loadAndApply(current, signal), error => this.report(error));
    }
    async start(): Promise<Settings> {
        if (!this.started) {
            this.started = true;
            this.lifetime.push(vscode.extensions.onDidChange(() => { void this.queue.request(); }));
            await this.queue.request(0);
        }
        return this.finalSettings;
    }
    async reload(): Promise<Settings> {
        this.halted = false;
        await this.queue.request(0);
        return this.finalSettings;
    }
    private outputPath(): string {
        const workspace = vscode.workspace.workspaceFile;
        if (workspace) {
            if (workspace.scheme !== 'file') { throw new Error('Save the workspace to a local .code-workspace file before applying settings.'); }
            return workspace.fsPath;
        }
        return path.join(this.folderPath, '.vscode', 'settings.json');
    }
    private conflict(): void {
        if (hasOriginalExtension()) {
            throw new Error('KalimahApps.tabaqa is available in this extension host. Disable it for this workspace and reload the window before using tabaqac.');
        }
    }
    private target(output: string): SettingsTarget {
        const configuration = () => vscode.workspace.getConfiguration();
        const pendingEdits = () => vscode.workspace.textDocuments.some(doc => doc.uri.scheme === 'file' && pathKey(doc.uri.fsPath) === pathKey(output) && doc.isDirty);
        return {
            pendingEdits,
            preflight: async () => {
                this.conflict();
                if (pendingEdits()) {
                    throw new ConfigError(output, 'Unsaved edits; save or discard them yourself before reloading');
                }
                if (await exists(output)) {
                    const value = parseObject(await fs.readFile(output, 'utf8'), output);
                    if (vscode.workspace.workspaceFile && value.settings !== undefined && !isObject(value.settings)) {
                        throw new ConfigError(output, 'workspace settings must be an object');
                    }
                }
                let writable = output;
                while (!await exists(writable)) {
                    const parent = path.dirname(writable);
                    if (parent === writable) { break; }
                    writable = parent;
                }
                try { await fs.access(writable, fs.constants.W_OK); }
                catch { throw new ConfigError(output, 'Output is not writable'); }
            },
            // inspect() may return an object even for an unknown key. Registered
            // settings have a default value (including null), unlike unknown keys.
            registered: key => configuration().inspect(key)?.defaultValue !== undefined,
            workspaceValue: key => {
                if (!existsSync(output)) { return undefined; }
                const root = parseObject(readFileSync(output, 'utf8'), output);
                const values = vscode.workspace.workspaceFile ? (isObject(root.settings) ? root.settings : {}) : root;
                return values[key];
            },
            update: async (key, value, expected) => {
                const present = await exists(output);
                const raw = present ? await fs.readFile(output, 'utf8') : undefined;
                const root = raw === undefined ? {} : parseObject(raw, output);
                const workspaceFile = !!vscode.workspace.workspaceFile;
                const values = workspaceFile ? (isObject(root.settings) ? root.settings : {}) : root;
                if (!equivalent(values[key], expected)) { throw new ConfigError(output, 'Workspace value changed before update'); }
                if (raw === undefined) {
                    await configuration().update(key, value, vscode.ConfigurationTarget.Workspace);
                    return;
                }
                if (raw.startsWith('\uFEFF')) {
                    await saveBomEdit(output, raw, editSettingValue(raw, key, value, workspaceFile), pendingEdits);
                    return;
                }
                const document = await vscode.workspace.openTextDocument(vscode.Uri.file(output));
                const opened = parseObject(document.getText(), output);
                const openedValues = workspaceFile ? (isObject(opened.settings) ? opened.settings : {}) : opened;
                if (!equivalent(openedValues[key], expected)) { throw new ConfigError(output, 'Workspace value changed while opening output'); }
                await saveLanguageEdit(document, key, value, workspaceFile, async (before, after) => {
                    // Send only the changed range to the editor.
                    let start = 0;
                    while (start < before.length && start < after.length && before[start] === after[start]) { start++; }
                    let end = before.length, nextEnd = after.length;
                    while (end > start && nextEnd > start && before[end - 1] === after[nextEnd - 1]) { end--; nextEnd--; }
                    const edit = new vscode.WorkspaceEdit();
                    edit.replace(document.uri, new vscode.Range(document.positionAt(start), document.positionAt(end)), after.slice(start, nextEnd));
                    return vscode.workspace.applyEdit(edit);
                }, () => fs.readFile(output, 'utf8'), document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n');
            },
        };
    }
    private async loadAndApply(current: () => boolean, signal: AbortSignal): Promise<void> {
        if (this.disposed || this.halted) { return; }
        const trace = newTrace();
        try {
            this.conflict();
            const output = this.outputPath();
            const loaded = await loadConfig(this.folderPath, output, trace, {
                signal,
                onDependency: files => this.updateWatchers(new Set([...this.dependencies, ...files])),
            });
            if (!current()) { return; }
            this.dependencies = new Set(trace.files);
            this.updateWatchers(this.dependencies);
            this.output.appendLine(`Selected: ${trace.selected.join(', ') || '(none)'}`);
            if (trace.shadowed.length) { this.output.appendLine(`Ignored lower-priority files: ${trace.shadowed.join(', ')}`); }
            trace.warnings.forEach(message => this.output.appendLine(`Warning: ${message}`));
            trace.references.forEach(source => this.output.appendLine(`Extends: ${displaySource(source)}`));
            if (loaded.parentOnly && Object.keys(loaded.settings).length) {
                const key = JSON.stringify([trace.selected, trace.references]);
                if (this.consentKey !== key) {
                    this.consentKey = key;
                    this.consent = false;
                    const answer = await vscode.window.showInformationMessage('tabaqac settings were found only in parent folders. Apply them to this workspace?', 'Yes', 'No');
                    // The queued load checks its own dependency key before reusing this answer.
                    this.consent = answer === 'Yes';
                }
                if (!this.consent) { return; }
            } else { this.consentKey = undefined; this.consent = false; }
            if (!current()) { return; }
            this.conflict();
            // Finish a started apply before processing the latest queued input change.
            const applied = await applySettings(loaded.settings, this.target(output), () => !this.disposed && !hasOriginalExtension());
            if (applied) {
                this.finalSettings = loaded.settings;
                this.tabaqaFiles = [...trace.selected];
                this.lastMessage = undefined;
                this.output.appendLine('Workspace settings applied successfully.');
            }
        } catch (error) {
            // A newer request owns any error from a cancelled read.
            if (!current() && !(error instanceof ApplyError)) { return; }
            this.dependencies = new Set([...this.dependencies, ...trace.files]);
            this.updateWatchers(this.dependencies);
            if (error instanceof ApplyError) { this.halted = true; }
            this.report(error);
        }
    }
    private updateWatchers(files: Set<string>): void {
        if (this.disposed) { return; }
        const plan = watchPlan(files);
        const keys = new Set([...plan.keys()].map(pathKey));
        for (const [key, entry] of this.watched) {
            if (!keys.has(key)) { entry.watcher.dispose(); this.watched.delete(key); }
        }
        for (const [base, targets] of plan) {
            const key = pathKey(base);
            const old = this.watched.get(key);
            if (old) { old.targets = targets; continue; }
            const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(base), '*'));
            const entry = { watcher, targets };
            const changed = (uri: vscode.Uri) => {
                const candidate = pathKey(uri.fsPath);
                const relevant = [...entry.targets].some(file => pathKey(file) === candidate);
                if (relevant) { void this.queue.request(); }
            };
            watcher.onDidChange(changed);
            watcher.onDidCreate(changed);
            watcher.onDidDelete(changed);
            this.watched.set(key, entry);
        }
    }
    private report(error: unknown): void {
        const message = error instanceof Error ? error.message : 'Unknown settings failure';
        this.output.appendLine(`Error: ${message}`);
        if (message !== this.lastMessage) {
            this.lastMessage = message;
            void vscode.window.showErrorMessage(`tabaqac: ${message}`);
        }
    }
    dispose(): void {
        this.disposed = true;
        this.queue.dispose();
        this.watched.forEach(entry => entry.watcher.dispose());
        this.watched.clear();
        this.lifetime.forEach(item => item.dispose());
    }
}
