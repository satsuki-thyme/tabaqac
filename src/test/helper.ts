import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import Mocha from 'mocha';
import { glob } from 'glob';
import { SettingsMerger } from '../settings-merger';
import { parseObject } from '../config';
import { assertSettings } from './assert-settings';

export const posixPath = (value: string): string => value.replaceAll('\\', '/');

// Legacy suite helper: only disposable workspaces, no source fixture deletion.
export async function checkSettingsFile(fixture: string): Promise<void> {
    if (process.env.TABAQAC_ISOLATED_TEST !== '1') { throw new Error('An isolated test workspace is required'); }
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) { throw new Error('No test workspace'); }
    const merger = new SettingsMerger(folder.uri.fsPath);
    try {
        await merger.start();
        const actual = parseObject(await fs.readFile(path.join(folder.uri.fsPath, '.vscode/settings.json'), 'utf8'), 'test settings');
        const expected = JSON.parse(await fs.readFile(path.resolve(__dirname, '../../src/test/fixtures', fixture), 'utf8'));
        assertSettings(actual, expected); // Never catch an assertion and report success.
    } finally { merger.dispose(); }
}
export async function runMocha(relative: string): Promise<void> {
    const mocha = new Mocha({ ui: 'tdd', timeout: 20000 });
    const files = glob.sync('**/*.test.js', { cwd: path.join(__dirname, 'suite', relative), absolute: true, ignore: '**/*.backup-*' });
    if (!files.length) { throw new Error('No tests discovered'); }
    files.forEach(file => mocha.addFile(file));
    await new Promise<void>((resolve, reject) => mocha.run(failures => failures ? reject(new Error(`${failures} tests failed`)) : resolve()));
}
