import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { parseObject } from '../../config';
import { registerEditorAcceptance } from './editor-acceptance';

const scenario = process.env.TABAQAC_TEST_CASE ?? 'folder';
const root = process.env.TABAQAC_TEST_ROOT!;
const injected = process.env.TABAQAC_TEST_INJECT_FAILURE === '1';
const reload = () => vscode.commands.executeCommand('tabaqac.reload');
async function until(check: () => Promise<boolean> | boolean, label: string): Promise<void> {
    const end = Date.now() + 12000;
    while (!await check()) {
        if (Date.now() > end) { throw new Error(`Timed out: ${label}`); }
        await new Promise(resolve => setTimeout(resolve, 40));
    }
}
async function identity(): Promise<void> {
    assert.equal(process.env.TABAQAC_ISOLATED_TEST, '1');
    assert.ok(root && path.basename(root).startsWith('tabaqac-integration-'));
    assert.equal(await fs.readFile(path.join(root, '.tabaqac-test-root'), 'utf8'), root);
    const extension = vscode.extensions.getExtension('satsuki-thyme.tabaqac');
    assert.ok(extension, 'development identity must be present; publisher rights are unverified');
    await extension.activate();
    assert.ok(extension.isActive);
    await fs.writeFile(path.join(root, 'host-started.json'), JSON.stringify({version:vscode.version,platform:process.platform,scenario,injected}));
}

if (injected) {
    suite('Intentional real-host failure signal', () => {
        suiteSetup(identity);
        test('intentional mismatch must reach Mocha and the outer process', async () => {
            await fs.writeFile(path.join(root, 'intentional-failure-reached.txt'), 'assertion reached');
            assert.equal(1, 2, 'TABAQAC_INTENTIONAL_FAILURE');
        });
    });
} else if (scenario === 'empty') {
    suite('Isolated empty window', () => {
        suiteSetup(identity);
        test('activation without a workspace performs no settings writes', async () => {
            assert.equal(vscode.workspace.workspaceFolders, undefined);
            const global = parseObject(await fs.readFile(path.join(root,'user-data/User/settings.json'),'utf8'),'global');
            assert.equal(global['editor.fontSize'],11);
            assert.equal(await fs.readFile(path.join(root,'second/.vscode/settings.json'),'utf8'),'{"editor.fontSize":31}');
        });
    });
} else {
    suite(`Isolated real host: ${scenario} (development identity)`, () => {
        let folder: string, input: string, output: string;
        let globalBefore: Buffer | undefined, secondBefore: Buffer | undefined;
        const readOutput = async () => {
            const text = await fs.readFile(output,'utf8');
            if (!text) { return {}; } // The file can be briefly empty during a native editor save.
            const raw = parseObject(text,output);
            return scenario === 'workspace' ? raw.settings as Record<string,unknown> : raw;
        };
        const resetOutput = async (settings: string) => {
            const text = scenario === 'workspace'
                ? `{"folders":[{"path":${JSON.stringify(folder)}},{"path":${JSON.stringify(path.join(root,'second'))}}],"settings":${settings},"launch":{}}`
                : settings;
            await fs.writeFile(output,text);
            const document = await vscode.workspace.openTextDocument(vscode.Uri.file(output));
            await until(() => !document.isDirty && document.getText() === text, 'output document catches up with disk');
        };
        const apply = async (settings: Record<string,unknown>) => {
            await fs.writeFile(input,JSON.stringify({root:true,settings}));
            await reload();
        };
        suiteSetup(async () => {
            await identity();
            folder = vscode.workspace.workspaceFolders![0].uri.fsPath;
            assert.equal(path.relative(folder,path.join(root,'workspace')),'');
            assert.equal(vscode.workspace.workspaceFolders!.length,scenario==='workspace'?2:1);
            input=path.join(folder,'.vscode/tabaqac.jsonc');
            output=scenario==='workspace'?path.join(root,'test.code-workspace'):path.join(folder,'.vscode/settings.json');
            globalBefore=await fs.readFile(path.join(root,'user-data/User/settings.json'));
            secondBefore=await fs.readFile(path.join(root,'second/.vscode/settings.json'));
        });
        async function snapshot(test: Mocha.Test, phase: 'before' | 'after'): Promise<void> {
            const name = test.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
            const destination = path.join(root, 'evidence', name);
            await fs.mkdir(destination, { recursive: true });
            const files = {
                input, output, global: path.join(root, 'user-data/User/settings.json'),
                second: path.join(root, 'second/.vscode/settings.json'),
            };
            for (const [label, file] of Object.entries(files)) {
                const prefix = path.join(destination, phase + '-' + label);
                try { await fs.copyFile(file, prefix + '.jsonc'); }
                catch (error) {
                    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') { throw error; }
                    await fs.writeFile(prefix + '.absent.txt', file);
                }
            }
        }
        setup(async function () {
            await fs.writeFile(input,'{"root":true,"settings":{}}');
            await reload();
            for(const name of ['tabaqac.json','tabaqa.json']) {await fs.rm(path.join(folder,'.vscode',name),{force:true});}
            await resetOutput('{"editor.fontSize":14,"editor.wordWrap":"on"}');
            await snapshot(this.currentTest!, 'before');
        });
        teardown(async function () {
            await snapshot(this.currentTest!, 'after');
        });
        suiteTeardown(async () => {
            if (globalBefore !== undefined) { assert.deepEqual(await fs.readFile(path.join(root,'user-data/User/settings.json')),globalBefore,'Global must remain byte-identical'); }
            if (secondBefore !== undefined) { assert.deepEqual(await fs.readFile(path.join(root,'second/.vscode/settings.json')),secondBefore,'second folder must remain byte-identical'); }
        });
        test('JSONC input, language keys and comments are retained', async () => {
            await resetOutput('{\n // top\n "editor.fontSize":14,"editor.wordWrap":"on","[javascript]":{/*language*/"editor.insertSpaces":true}}');
            await fs.writeFile(input,'{/*input*/"root":true,"settings":{"editor.fontSize":16,"[javascript]":{"editor.insertSpaces":false},},}');
            await reload();
            const text=await fs.readFile(output,'utf8'), values=await readOutput();
            assert.ok(text.includes('// top'));assert.ok(text.includes('/*language*/'));
            assert.equal(values['editor.fontSize'],16);assert.equal(values['editor.wordWrap'],'on');
            assert.deepEqual(JSON.parse(JSON.stringify(values['[javascript]'])),{'editor.insertSpaces':false},'do not copy Global tabSize');
        });
        test('ordinary object comments survive; omitted properties are removed', async () => {
            await resetOutput('{"files.associations":{/*keep*/"*.one":"plaintext", "*.two":"json"},"editor.wordWrap":"on"}');
            await apply({'files.associations':{'*.one':'markdown'}});
            assert.ok((await fs.readFile(output,'utf8')).includes('/*keep*/'));
            assert.deepEqual(JSON.parse(JSON.stringify((await readOutput())['files.associations'])),{'*.one':'markdown'});
        });
        test('all seven nonempty candidate combinations select exactly one file', async () => {
            const names=['tabaqac.jsonc','tabaqac.json','tabaqa.json'];
            for(let mask=1;mask<8;mask++) {
                for(let i=0;i<3;i++) {
                    const file=path.join(folder,'.vscode',names[i]);
                    if(mask&(1<<i)) {await fs.writeFile(file,JSON.stringify({root:true,settings:{'editor.fontSize':20+i}}));}
                    else {await fs.rm(file,{force:true});}
                }
                await reload();
                assert.equal((await readOutput())['editor.fontSize'],20+names.findIndex((_,i)=>!!(mask&(1<<i))),`mask ${mask}`);
            }
        });
        test('invalid selected input does not fall back or change bytes', async () => {
            await fs.writeFile(path.join(folder,'.vscode/tabaqa.json'),'{"root":true,"settings":{"editor.fontSize":30}}');
            const before=await fs.readFile(output);
            for(const text of ['{','// only comment','{"settings":[]}',"{settings:{}}"]){
                await fs.writeFile(input,text);await reload();assert.deepEqual(await fs.readFile(output),before);
            }
        });
        test('relative and absolute local JSONC extends are applied', async () => {
            const base=path.join(root,'base.jsonc');
            await fs.writeFile(base,'{/*base*/"editor.fontSize":19,"editor.tabSize":3,}');
            for(const reference of ['../../base.jsonc',base]) {
                await fs.writeFile(input,JSON.stringify({root:true,extends:reference,settings:{'editor.fontSize':18}}));
                await reload();assert.equal((await readOutput())['editor.fontSize'],18);assert.equal((await readOutput())['editor.tabSize'],3);
            }
        });
        test('self-reference and unknown setting failures preserve output bytes', async () => {
            const before=await fs.readFile(output);
            await fs.writeFile(input,JSON.stringify({root:true,extends:output}));await reload();
            assert.deepEqual(await fs.readFile(output),before);
            await apply({'editor.fontSize':19,'tabaqac.unregisteredTestKey':1});
            assert.deepEqual(await fs.readFile(output),before);
        });
        test('automatic create, change and delete events reselect candidates', async () => {
            const lower=path.join(folder,'.vscode/tabaqa.json');
            await fs.writeFile(lower,'{"root":true,"settings":{"editor.fontSize":17}}');
            await fs.rm(input);await until(async()=>(await readOutput())['editor.fontSize']===17,'delete selects legacy');
            await fs.writeFile(input,'{"root":true,"settings":{"editor.fontSize":18}}');
            await until(async()=>(await readOutput())['editor.fontSize']===18,'create selects JSONC');
            await fs.writeFile(input,'{"root":true,"settings":{"editor.fontSize":19}}');
            await until(async()=>(await readOutput())['editor.fontSize']===19,'change reloads JSONC');
        });
        test('external extends creation and changes recover through watchers', async () => {
            const base=path.join(root,'single-recoverable.jsonc');
            await fs.writeFile(input,JSON.stringify({root:true,extends:base}));await reload();
            await new Promise(resolve => setTimeout(resolve, 750)); // Wait for the external native watcher to subscribe.
            await fs.writeFile(base,'{"editor.fontSize":21}');
            await until(async()=>(await readOutput())['editor.fontSize']===21,'missing dependency created');
            await fs.writeFile(base,'{"editor.fontSize":22}');
            await until(async()=>(await readOutput())['editor.fontSize']===22,'external dependency changed');
        });
        test('multiple references recover through watchers and failures leave the prior bytes intact', async () => {
            const one = path.join(root, 'one.jsonc');
            const two = path.join(root, 'two.json');
            const wrapper = {root: true, extends: ['../../one.jsonc', two], settings: {'editor.tabSize': 5}};
            await fs.writeFile(input, JSON.stringify(wrapper));
            await reload();
            await fs.writeFile(two, '{"editor.fontSize":24,"editor.tabSize":3,"[javascript]":{"editor.renderWhitespace":"all"}}');
            await fs.writeFile(one, '{/* one */"editor.fontSize":20,"editor.wordWrap":"off","[javascript]":{"editor.insertSpaces":true},}');
            await until(async () => {
                const values = await readOutput();
                return values['editor.fontSize'] === 24 && values['editor.tabSize'] === 5;
            }, 'both missing references created and applied');
            let values = await readOutput();
            assert.equal(values['editor.tabSize'], 5);
            assert.equal(values['editor.wordWrap'], 'off');
            assert.deepEqual(JSON.parse(JSON.stringify(values['[javascript]'])), {
                'editor.insertSpaces': true, 'editor.renderWhitespace': 'all',
            });
            await fs.writeFile(one, '{"editor.wordWrap":"bounded"}');
            await until(async () => (await readOutput())['editor.wordWrap'] === 'bounded', 'first reference changed');
            await fs.writeFile(two, '{"editor.fontSize":25}');
            await until(async () => (await readOutput())['editor.fontSize'] === 25, 'second reference changed');
            const before = await fs.readFile(output);
            await fs.rm(two);
            await fs.writeFile(one, '{"editor.wordWrap":"off"}');
            await reload();
            assert.deepEqual(await fs.readFile(output), before);
            await fs.writeFile(two, '{"editor.fontSize":26}');
            await until(async () => (await readOutput())['editor.fontSize'] === 26, 'deleted reference is recreated');
            values = await readOutput();
            assert.equal(values['editor.wordWrap'], 'off');
            const restored = await fs.readFile(output);
            for (const invalid of [
                '{"root":true,"extends":"../../one.jsonc","extends":"../../two.json","settings":{"editor.fontSize":31}}',
                '{"root":true,"extends":["../../one.jsonc",false],"settings":{"editor.fontSize":31}}',
                JSON.stringify({...wrapper, extends: ['../../one.jsonc', output]}),
            ]) {
                await fs.writeFile(input, invalid);
                await reload();
                assert.deepEqual(await fs.readFile(output), restored);
            }
            await fs.writeFile(input, JSON.stringify(wrapper));
            await fs.writeFile(two, '{"[javascript]":null}');
            await reload();
            assert.deepEqual(await fs.readFile(output), restored);
            await fs.writeFile(two, '{"editor.fontSize":27}');
            await until(async () => (await readOutput())['editor.fontSize'] === 27, 'invalid dependency fixed');
        });

        test('mergeObjects applies sixteen disjoint entries and removes dropped input items', async () => {
            const common = path.join(folder, '.vscode', 'common-associations.json');
            const work = path.join(folder, '.vscode', 'work-associations.json');
            const shared = {'*.shared': 'plaintext'};
            const workOnly = Object.fromEntries(Array.from({length: 15}, (_, i) => [`*.work-${i}`, 'markdown']));
            const wrapper = {root: true, extends: ['./common-associations.json', './work-associations.json']};
            await resetOutput('{"files.associations":{ /* keep */ "*.previous": "json" },"editor.wordWrap":"on"}');
            await fs.writeFile(common, JSON.stringify({'files.associations': shared}));
            await fs.writeFile(work, JSON.stringify({'files.associations': workOnly}));
            await fs.writeFile(input, JSON.stringify({...wrapper, mergeObjects:['files.associations']}));
            await reload();
            assert.deepEqual(JSON.parse(JSON.stringify((await readOutput())['files.associations'])), {...shared, ...workOnly});
            const first = await fs.readFile(output);
            assert.ok(first.toString('utf8').includes('/* keep */'));
            await reload();
            assert.deepEqual(await fs.readFile(output), first);
            await fs.writeFile(input, JSON.stringify({...wrapper, mergeObjects:[null]}));
            await reload();
            assert.deepEqual(await fs.readFile(output), first);
            await fs.writeFile(input, JSON.stringify(wrapper));
            await reload();
            assert.deepEqual(JSON.parse(JSON.stringify((await readOutput())['files.associations'])), workOnly);
            assert.equal((await readOutput())['editor.wordWrap'], 'on');
        });

        for (const eol of ['\n', '\r\n']) {
            test(`local edits preserve ${eol.length === 2 ? 'CRLF and BOM' : 'LF'} and do not accumulate empty lines`, async () => {
                const bom = eol.length === 2 ? '\uFEFF' : '';
                const workspace = scenario === 'workspace';
                const prefix = workspace
                    ? ['{', '  "folders": [ { "path": "workspace" }, { "path": "second" } ],', '  "settings": {']
                    : ['{'];
                const suffix = workspace ? ['  },', '', '  "launch": { /* keep workspace */ }', '}', ''] : ['}', ''];
                const indent = workspace ? '    ' : '  ';
                const initial = [
                    '// user heading', '', '"editor.wordWrap": "on",', '"editor.fontSize": 14,',
                    '"files.associations": {', '  "*.one": "plaintext", // keep first', '  "*.two": "json"', '},',
                    '"editor.rulers": [', '  40,', '  60,', '  80 /* keep ruler */', '],',
                    '"[javascript]": {', '  "editor.rulers": [', '    70,', '    90', '  ]', '}',
                ];
                const text = [...prefix, ...initial.map(line => line ? indent + line : ''), ...suffix].join(eol);
                await fs.writeFile(output, bom + text);
                await until(async () => (await vscode.workspace.openTextDocument(vscode.Uri.file(output))).getText().replace(/^\uFEFF/, '') === text,
                    'formatted file loaded');
                const narrow = { 'editor.fontSize': 15, 'editor.minimap.enabled': false,
                    'files.associations': {'*.one': 'markdown'}, 'editor.rulers': [50], '[javascript]': {'editor.rulers': [72]} };
                const wide = { 'editor.fontSize': 16, 'editor.minimap.enabled': true,
                    'files.associations': {'*.one': 'plaintext', '*.two': 'json'}, 'editor.rulers': [40, 60, 80], '[javascript]': {'editor.rulers': [70, 90]} };
                const blanks = (outputText: string) => outputText.split(eol).slice(0, -1).filter(line => /^[\t ]*$/.test(line)).length;
                for (const settings of [narrow, wide, narrow, wide, narrow]) {
                    await apply(settings);
                    const values = await readOutput();
                    for (const [key, value] of Object.entries(settings)) {
                        assert.deepEqual(JSON.parse(JSON.stringify(values[key] ?? null)), value, key);
                    }
                    const first = await fs.readFile(output);
                    const saved = first.toString('utf8');
                    assert.ok(saved.startsWith(bom + prefix.join(eol) + eol), saved);
                    assert.ok(saved.endsWith(suffix.join(eol)), saved);
                    assert.equal(blanks(saved), blanks(text), saved);
                    assert.equal(saved.replace(/\r\n/g, '').includes('\n'), eol === '\n');
                    for (const comment of ['// user heading', '// keep first', '/* keep ruler */']) {
                        assert.equal(saved.split(comment).length, 2, saved);
                    }
                    assert.ok(saved.includes(indent + '// user heading' + eol + eol + indent + '"editor.wordWrap": "on",'), saved);
                    await reload();
                    assert.deepEqual(await fs.readFile(output), first, 'same settings leave every byte unchanged');
                }
            });
        }

        test('empty settings retain previously applied keys', async () => {
            await apply({'editor.fontSize':23});const before=await fs.readFile(output);await apply({});
            assert.deepEqual(await fs.readFile(output),before);
        });
        test('dirty output is not saved or overwritten', async () => {
            const before=await fs.readFile(output);
            const document=await vscode.workspace.openTextDocument(vscode.Uri.file(output));
            const edit=new vscode.WorkspaceEdit();edit.insert(document.uri,new vscode.Position(0,0),'// unsaved user edit\n');
            assert.ok(await vscode.workspace.applyEdit(edit));
            try {await apply({'editor.fontSize':28});assert.ok(document.isDirty);assert.deepEqual(await fs.readFile(output),before);}
            finally { await document.save(); } // Test-owned buffer only; leave failures available in retained workspace.
        });
        test('three names use JSONC; schema accepts trailing commas and offers root', async () => {
            for(const name of ['tabaqac.jsonc','tabaqac.json','tabaqa.json']) {
                const uri=vscode.Uri.file(path.join(folder,'.vscode',name));
                await fs.writeFile(uri.fsPath,'{\n "root":true,\n "settings":{},\n}');
                const document=await vscode.workspace.openTextDocument(uri);assert.equal(document.languageId,'jsonc');
                await vscode.window.showTextDocument(document);
                await until(async()=>{
                    const result=await vscode.commands.executeCommand<vscode.CompletionList>('vscode.executeCompletionItemProvider',uri,new vscode.Position(1,1));
                    return !!result?.items.some(item=>(typeof item.label==='string'?item.label:item.label.label).includes('extends'));
                },`schema completion: ${name}`);
                assert.ok(!vscode.languages.getDiagnostics(uri).some(d=>d.severity<=vscode.DiagnosticSeverity.Warning),name);
            }
        });
        test('schema reports root type mismatch', async () => {
            await fs.writeFile(input,'{"root":"invalid","settings":{}}');
            const uri=vscode.Uri.file(input);await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));
            await until(()=>vscode.languages.getDiagnostics(uri).some(d=>/boolean|type/i.test(d.message)),'schema type diagnostic');
        });
        test('schema accepts extends arrays and diagnoses invalid elements', async () => {
            const uri = vscode.Uri.file(input);
            const show = async (text: string) => {
                await fs.writeFile(input, text);
                const document = await vscode.workspace.openTextDocument(uri);
                await vscode.window.showTextDocument(document);
                await until(() => document.getText() === text, 'extends schema input catches up');
            };
            await show('{"root":true,"extends":["./base.jsonc",false]}');
            await until(() => vscode.languages.getDiagnostics(uri).some(d => /type|string/i.test(d.message)), 'extends item diagnosis');
            await show('{"root":true,"extends":["./base.jsonc","https://example.com/editor.json",],}');
            await until(() => !vscode.languages.getDiagnostics(uri).some(d => d.severity <= vscode.DiagnosticSeverity.Warning),
                'extends list accepted by editor schema');
        });
        test('bundled schema accepts mergeObjects and diagnoses invalid elements', async () => {
            const uri = vscode.Uri.file(input);
            const invalid = '{"root":true,"mergeObjects":[false]}';
            await fs.writeFile(input, invalid);
            const document = await vscode.workspace.openTextDocument(uri);
            await vscode.window.showTextDocument(document);
            await until(() => document.getText() === invalid &&
                vscode.languages.getDiagnostics(uri).some(d => /string|type/i.test(d.message)), 'mergeObjects item diagnosis');
            const valid = '{"root":true,"mergeObjects":["files.associations",],}';
            await fs.writeFile(input, valid);
            await until(() => document.getText() === valid &&
                !vscode.languages.getDiagnostics(uri).some(d => d.severity <= vscode.DiagnosticSeverity.Warning),
            'mergeObjects accepted by the editor schema');
        });
        if (scenario === 'folder') {
            registerEditorAcceptance({
                folder: () => folder, input: () => input, output: () => output,
                readOutput, resetOutput, apply, reload, until,
            });
        }
    });
}
