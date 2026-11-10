import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { parseObject } from '../../config';

suite('Isolated extension host (development identity, publisher rights unverified)', () => {
    let folder: string;
    suiteSetup(async () => {
        assert.equal(process.env.TABAQAC_ISOLATED_TEST, '1');
        folder = vscode.workspace.workspaceFolders![0].uri.fsPath;
        const extension = vscode.extensions.getExtension('satsuki-thyme.tabaqac');
        assert.ok(extension, 'development extension must be present');
        await extension.activate();
        assert.ok(extension.isActive);
    });
    test('JSONC input preserves output comments and unrelated keys', async () => {
        const output = path.join(folder, '.vscode/settings.json');
        await fs.writeFile(output, '{\n // keep this comment\n "editor.fontSize": 14,\n "editor.wordWrap": "on",\n "[javascript]": { /* keep language comment */ "editor.tabSize": 3}\n}');
        await fs.writeFile(path.join(folder, '.vscode/tabaqac.jsonc'), '{/* input */"root":true,"settings":{"editor.fontSize":16,"[javascript]":{"editor.insertSpaces":false},},}');
        await vscode.commands.executeCommand('tabaqac.reload');
        const text = await fs.readFile(output, 'utf8');
        const value = parseObject(text, output);
        assert.ok(text.includes('// keep this comment'));
        assert.ok(text.includes('/* keep language comment */'));
        assert.equal(value['editor.fontSize'],16);
        assert.equal(value['editor.wordWrap'],'on');
        assert.deepEqual(JSON.parse(JSON.stringify(value['[javascript]'])), {'editor.tabSize':3,'editor.insertSpaces':false});
    });
    test('invalid higher priority input leaves output bytes unchanged', async () => {
        const output = path.join(folder, '.vscode/settings.json');
        const before = await fs.readFile(output);
        await fs.writeFile(path.join(folder, '.vscode/tabaqa.json'), '{"root":true,"settings":{"editor.fontSize":30}}');
        await fs.writeFile(path.join(folder, '.vscode/tabaqac.jsonc'), '{');
        await vscode.commands.executeCommand('tabaqac.reload');
        assert.deepEqual(await fs.readFile(output), before);
    });
    test('three selected names use JSONC language mode', async () => {
        for (const name of ['tabaqac.jsonc','tabaqac.json','tabaqa.json']) {
            const uri = vscode.Uri.file(path.join(folder,'.vscode',name));
            if(name==='tabaqac.json'){await fs.writeFile(uri.fsPath,'{}');}
            const document = await vscode.workspace.openTextDocument(uri);
            assert.equal(document.languageId,'jsonc',name);
        }
    });
});
