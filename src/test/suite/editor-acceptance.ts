import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { parseObject } from '../../config';

interface EditorTestContext {
    folder(): string;
    input(): string;
    output(): string;
    readOutput(): Promise<Record<string, unknown>>;
    resetOutput(settings: string): Promise<void>;
    apply(settings: Record<string, unknown>): Promise<void>;
    reload(): PromiseLike<unknown>;
    until(check: () => boolean | Promise<boolean>, label: string): Promise<void>;
}

export function registerEditorAcceptance(context: EditorTestContext): void {
    test('a directory link to the output is refused before direct settings are applied', async () => {
        const target = path.dirname(context.output());
        const link = path.join(context.folder(), 'linked-output-directory');
        await fs.symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir');
        const reference = path.join(link, path.basename(context.output()));
        assert.equal(path.relative(await fs.realpath(reference), await fs.realpath(context.output())), '');
        const before = await fs.readFile(context.output());
        const desired = 37;
        assert.notEqual((await context.readOutput())['editor.fontSize'], desired);
        await fs.writeFile(context.input(), JSON.stringify({
            root: true, extends: reference, settings: { 'editor.fontSize': desired },
        }));
        await context.reload();
        assert.deepEqual(await fs.readFile(context.output()), before);
        await fs.writeFile(path.join(process.env.TABAQAC_TEST_ROOT!, 'output-link.json'), JSON.stringify({
            reference, resolved: await fs.realpath(reference), expected: await fs.realpath(context.output()),
            preserved: before.toString('utf8'), directSetting: desired,
        }, null, 2));
    });

    test('array and nested language edits retain comments through save and editor Undo', async () => {
        await context.resetOutput([
            '{',
            '  "editor.wordWrap": "on",',
            '  "editor.rulers": [/*array*/ 70, 80, /*trailing ruler*/ 90],',
            '  "[javascript]": {',
            '    "editor.tabSize": 3,',
            '    "editor.rulers": [{"column": /*first column*/ 60}, {"column": /*removed column*/ 80}],',
            '    "editor.codeActionsOnSave": {/*actions*/ "source.fixAll": "never"}',
            '  }',
            '}',
        ].join('\n'));
        const uri = vscode.Uri.file(context.output());
        const editor = await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));
        await context.apply({ 'editor.rulers': [72, 82] });
        const beforeLanguageEdit = await fs.readFile(context.output(), 'utf8');
        assert.deepEqual(parseObject(beforeLanguageEdit, context.output())['editor.rulers'], [72, 82]);
        const language = {
            'editor.rulers': [{ column: 75, color: '#ff0000' }],
            'editor.codeActionsOnSave': { 'source.organizeImports': 'explicit' },
        };
        await context.apply({ '[javascript]': language });
        const saved = await fs.readFile(context.output(), 'utf8');
        const lines = saved.split(/\r?\n/);
        assert.ok(lines.includes('      "color": "#ff0000"'), saved);
        assert.ok(lines.some(line => line.startsWith('      "source.organizeImports": "explicit"')), saved);
        assert.equal(lines.filter(line => line.startsWith("    }")).length, 2, saved);
        assert.equal(editor.document.getText(), saved);
        assert.ok(!editor.document.isDirty);
        const values = await context.readOutput();
        assert.deepEqual(JSON.parse(JSON.stringify(values['[javascript]'])), { 'editor.tabSize': 3, ...language });
        assert.equal(values['editor.wordWrap'], 'on');
        assert.deepEqual(values['editor.rulers'], [72, 82]);
        for (const comment of ['/*array*/', '/*trailing ruler*/', '/*first column*/', '/*removed column*/', '/*actions*/']) {
            assert.equal(saved.split(comment).length, 2, comment);
        }

        await context.apply({});
        assert.equal(vscode.window.activeTextEditor?.document, editor.document);
        await vscode.commands.executeCommand('undo');
        try {
            await context.until(() => editor.document.getText() === beforeLanguageEdit, 'Undo restores the entire previous language value');
            assert.ok(editor.document.isDirty);
            assert.equal(await fs.readFile(context.output(), 'utf8'), saved);
            await fs.writeFile(path.join(process.env.TABAQAC_TEST_ROOT!, 'editor-undo.json'), JSON.stringify({
                beforeLanguageEdit, saved, undoBuffer: editor.document.getText(), dirty: editor.document.isDirty,
            }, null, 2));
        } finally {
            if (editor.document.isDirty) { await editor.document.save(); }
        }
    });

    test('arbitrary extends files retain their contents, editor modes and explicit association', async () => {
        const associated = 'custom-mode.json';
        const associations = { [associated]: 'plaintext' };
        await context.resetOutput(JSON.stringify({ 'files.associations': associations, 'editor.wordWrap': 'on' }));
        await context.until(() => vscode.workspace.getConfiguration('files', vscode.Uri.file(context.folder()))
            .get<Record<string, string>>('associations')?.[associated] === 'plaintext', 'workspace association is active');
        const cases = [
            { name: 'plain-reference.json', mode: 'json', size: 18 },
            { name: 'commented-reference.jsonc', mode: 'jsonc', size: 19 },
            { name: associated, mode: 'plaintext', size: 20 },
        ];
        const observed = [];
        for (const item of cases) {
            const reference = vscode.Uri.file(path.join(context.folder(), item.name));
            const source = `{/*raw settings*/"editor.fontSize":${item.size},}`;
            await fs.writeFile(reference.fsPath, source);
            const document = await vscode.workspace.openTextDocument(reference);
            await vscode.window.showTextDocument(document);
            assert.equal(document.languageId, item.mode);
            const wrapper = JSON.stringify({ root: true, extends: `../${item.name}` });
            await fs.writeFile(context.input(), wrapper);
            await context.reload();
            const values = await context.readOutput();
            assert.equal(values['editor.fontSize'], item.size);
            assert.deepEqual(JSON.parse(JSON.stringify(values['files.associations'])), associations);
            assert.equal(await fs.readFile(reference.fsPath, 'utf8'), source);
            assert.equal(await fs.readFile(context.input(), 'utf8'), wrapper);
            assert.equal(document.languageId, item.mode);
            observed.push({ filename: item.name, languageId: document.languageId, appliedFontSize: values['editor.fontSize'] });
        }
        await fs.writeFile(path.join(process.env.TABAQAC_TEST_ROOT!, 'arbitrary-extends.json'), JSON.stringify(observed, null, 2));
    });
}
