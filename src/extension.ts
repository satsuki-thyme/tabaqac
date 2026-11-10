import * as vscode from 'vscode';
import { SettingsMerger } from './settings-merger';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder || folder.uri.scheme !== 'file') { return; }
    const output = vscode.window.createOutputChannel('tabaqac');
    const merger = new SettingsMerger(folder.uri.fsPath, output);
    context.subscriptions.push(output, merger,
        vscode.commands.registerCommand('tabaqac.reload', () => merger.reload()));
    await merger.start();
}

export function deactivate(): void { /* Subscriptions dispose the merger and watchers. */ }
