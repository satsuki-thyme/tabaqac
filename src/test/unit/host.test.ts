import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { applyEdits, modify } from 'jsonc-parser';
import { parseObject } from '../../config';
import type { SettingsMerger } from '../../settings-merger';

type EventKind = 'create' | 'change' | 'delete';
type Listener = (uri: {fsPath:string}) => void;
class Watcher {
    disposed=false;
    listeners: Record<EventKind,Listener[]>={create:[],change:[],delete:[]};
    constructor(readonly pattern:{baseUri:{fsPath:string};pattern:string}){}
    onDidCreate(listener:Listener):void{this.listeners.create.push(listener);}
    onDidChange(listener:Listener):void{this.listeners.change.push(listener);}
    onDidDelete(listener:Listener):void{this.listeners.delete.push(listener);}
    dispose():void{this.disposed=true;}
}

suite('Extension host adapter (simulated API; real host acceptance is separate)',()=>{
    let root:string, folder:string, output:string;
    let Merger:typeof SettingsMerger;
    let merger:SettingsMerger;
    let conflict=false, dirty=false, answer:string|undefined='Yes', prompts=0, writes=0, failAt=0;
    let watchers:Watcher[]=[];
    let messages:string[]=[];
    let extensionChanged:()=>void=()=>{};
    const registered=new Set(['editor.fontSize','editor.tabSize','editor.insertSpaces','editor.wordWrap','files.associations']);
    const values=()=>fs.existsSync(output)?parseObject(fs.readFileSync(output,'utf8'),output):{};
    const disposable={dispose:()=>{}};
    let onOpen: () => void = () => {};
    let document: { uri:{scheme:string;fsPath:string}; isDirty:boolean; version:number; text:string; getText:()=>string; positionAt:(n:number)=>number; save:()=>Promise<boolean> } | undefined;
    const mock={
        Range:class {constructor(readonly start:number,readonly end:number){}},
        WorkspaceEdit:class { edits:Array<{range:{start:number;end:number};text:string}>=[]; replace(_uri:unknown,range:{start:number;end:number},text:string):void{this.edits.push({range,text});} },
        ConfigurationTarget:{Workspace:2},
        EndOfLine:{LF:1,CRLF:2},
        Uri:{file:(file:string)=>({fsPath:file,scheme:'file'})},
        RelativePattern:class {constructor(readonly baseUri:{fsPath:string},readonly pattern:string){}},
        extensions:{getExtension:()=>conflict?{isActive:false}:undefined,onDidChange:(listener:()=>void)=>{extensionChanged=listener;return disposable;}},
        window:{createOutputChannel:()=>({appendLine:(line:string)=>messages.push(line),dispose:()=>{}}),showErrorMessage:async(message:string)=>{messages.push(message);},showInformationMessage:async()=>{prompts++;return answer;}},
        workspace:{
            workspaceFile:undefined,
            openTextDocument:async(uri:{scheme:string;fsPath:string})=>{
                onOpen();
                const doc={uri,isDirty:false,version:1,text:fs.readFileSync(output,'utf8'),getText:()=>doc.text,positionAt:(n:number)=>n,
                    save:async()=>{writes++;fs.writeFileSync(output,doc.text);doc.isDirty=false;return true;}};
                document=doc;return doc;
            },
            applyEdit:async(edit:{edits:Array<{range:{start:number;end:number};text:string}>})=>{
                if (failAt && writes + 1 === failAt) { writes++; return false; }
                assert.ok(document);for(const item of edit.edits){document.text=document.text.slice(0,item.range.start)+item.text+document.text.slice(item.range.end);}
                document.version++;document.isDirty=true;return true;
            },
            get textDocuments(){if(document?.isDirty){return [document];} return dirty?[{uri:{scheme:'file',fsPath:output},isDirty:true}]:[];},
            createFileSystemWatcher:(pattern:{baseUri:{fsPath:string};pattern:string})=>{const w=new Watcher(pattern);watchers.push(w);return w;},
            getConfiguration:()=>({
                inspect:(key:string)=>({key,defaultValue:registered.has(key)?null:undefined,workspaceValue:values()[key]}),
                update:async(key:string,value:unknown,target:number)=>{
                    assert.equal(target,2,'must never target Global');
                    writes++; if(failAt&&writes===failAt){throw new Error('injected update failure');}
                    const text=fs.existsSync(output)?fs.readFileSync(output,'utf8'):'{}';
                    const result=applyEdits(text,modify(text,[key],value,{formattingOptions:{insertSpaces:true,tabSize:2}}));
                    fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,result);
                },
            }),
        },
    };
    const write=(relative:string,text:string)=>{const file=path.join(root,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);return file;};
    const emit=(kind:EventKind,file:string)=>{for(const watcher of watchers.filter(w=>!w.disposed)){assert.equal(watcher.pattern.pattern,'*');if(watcher.pattern.baseUri.fsPath===path.dirname(file)){watcher.listeners[kind].forEach(listener=>listener({fsPath:file}));}}};
    const until=async(condition:()=>boolean)=>{const deadline=Date.now()+2500;while(!condition()){if(Date.now()>deadline){throw new Error('Timed out waiting for a simulated watcher event');}await new Promise(r=>setTimeout(r,10));}};
    suiteSetup(()=>{
        const Module=require('node:module') as { _load:(request:string,...args:unknown[])=>unknown };
        const load=Module._load;
        Module._load=function(request,...args){return request==='vscode'?mock:load.call(this,request,...args);};
        try{Merger=(require('../../settings-merger') as {SettingsMerger:typeof SettingsMerger}).SettingsMerger;}
        finally{Module._load=load;}
    });
    setup(()=>{
        onOpen=()=>{};document=undefined;root=fs.mkdtempSync(path.join(os.tmpdir(),'tabaqac-host-'));folder=path.join(root,'child');fs.mkdirSync(folder);
        output=path.join(folder,'.vscode/settings.json');watchers=[];messages=[];conflict=false;dirty=false;answer='Yes';prompts=0;writes=0;failAt=0;
        write('.vscode/tabaqa.json','{"root":true,"settings":{"editor.fontSize":15}}');
        merger=new Merger(folder);
    });
    teardown(()=>{merger.dispose();fs.rmSync(root,{recursive:true,force:true});});
    test('constructor does not load; start is idempotent; parent consent is remembered',async()=>{
        assert.equal(writes,0);assert.equal(watchers.length,0);
        await merger.start();await merger.start();assert.equal(prompts,1);assert.equal(writes,1);
        write('.vscode/tabaqa.json','{"root":true,"settings":{"editor.fontSize":17}}');await merger.reload();
        assert.equal(prompts,1);assert.equal(values()['editor.fontSize'],17);
    });
    for(const choice of ['No',undefined]){
        test(`parent consent ${choice??'dismiss'} makes no writes`,async()=>{answer=choice;await merger.start();await merger.reload();assert.equal(writes,0);assert.equal(prompts,1);});
    }
    for (const choice of ['Yes', 'No', undefined]) {
        test(`pending parent consent ${choice ?? 'dismiss'} survives a reload of the same dependency`, async () => {
            const notify = mock.window.showInformationMessage;
            let respond!: (value: string | undefined) => void;
            mock.window.showInformationMessage = () => {
                prompts++;
                return new Promise(resolve => { respond = resolve; });
            };
            try {
                const initial = merger.start();
                await until(() => prompts === 1);
                write('.vscode/tabaqa.json', '{"root":true,"settings":{"editor.fontSize":18}}');
                const reload = merger.reload();
                // Allow any unexpected second notification to complete so the assertion can report it.
                mock.window.showInformationMessage = notify;
                respond(choice);
                await Promise.all([initial, reload]);
                assert.equal(prompts, 1);
                assert.equal(writes, choice === 'Yes' ? 1 : 0);
                assert.equal(values()['editor.fontSize'], choice === 'Yes' ? 18 : undefined);
            } finally {
                mock.window.showInformationMessage = notify;
            }
        });
    }
    test('an answer for a superseded parent reference does not authorize its replacement', async () => {
        const notify = mock.window.showInformationMessage;
        const responses: Array<(value: string) => void> = [];
        mock.window.showInformationMessage = () => new Promise(resolve => { responses.push(resolve); });
        write('base-a.json', '{"editor.fontSize":18}');
        write('base-b.json', '{"editor.fontSize":22}');
        write('.vscode/tabaqa.json', '{"root":true,"extends":"../base-a.json"}');
        try {
            const initial = merger.start();
            await until(() => responses.length === 1);
            write('.vscode/tabaqa.json', '{"root":true,"extends":"../base-b.json"}');
            const reload = merger.reload();
            responses[0]('Yes');
            await until(() => responses.length === 2);
            assert.equal(writes, 0);
            responses[1]('Yes');
            await Promise.all([initial, reload]);
            assert.equal(writes, 1);
            assert.equal(values()['editor.fontSize'], 22);
        } finally {
            mock.window.showInformationMessage = notify;
        }
    });
    test('new parent dependency asks again; removing local config asks again',async()=>{
        await merger.start();assert.equal(prompts,1);
        write('.vscode/tabaqac.jsonc','{"root":true,"settings":{"editor.fontSize":16}}');await merger.reload();assert.equal(prompts,2);
        const local=write('child/.vscode/tabaqac.jsonc','{"root":true,"settings":{"editor.fontSize":19}}');await merger.reload();assert.equal(prompts,2);
        fs.unlinkSync(local);await merger.reload();assert.equal(prompts,3);
    });
    test('create/change/delete events reselect names, and invalid selected input keeps bytes',async()=>{
        const legacy=write('child/.vscode/tabaqa.json','{"root":true,"settings":{"editor.fontSize":16}}');
        await merger.start();assert.equal(values()['editor.fontSize'],16);
        const newer=write('child/.vscode/tabaqac.jsonc','{"root":true,"settings":{"editor.fontSize":18}}');emit('create',newer);
        await until(()=>values()['editor.fontSize']===18);
        const before=fs.readFileSync(output);fs.writeFileSync(newer,'{');emit('change',newer);
        await until(()=>messages.some(m=>m.includes('line 1')));assert.deepEqual(fs.readFileSync(output),before);
        assert.equal(merger.finalSettings['editor.fontSize'],18);
        fs.unlinkSync(newer);emit('delete',newer);await until(()=>values()['editor.fontSize']===16);
        fs.writeFileSync(legacy,'{"root":true,"settings":{"editor.fontSize":20}}');emit('change',legacy);await until(()=>values()['editor.fontSize']===20);
    });
    test('creation of previously absent .vscode switches watchers',async()=>{
        answer='No';await merger.start();assert.equal(writes,0);
        write('child/.vscode/tabaqac.json','{"root":true,"settings":{"editor.fontSize":21}}');
        emit('create',path.join(folder,'.vscode'));
        await until(()=>values()['editor.fontSize']===21);
        assert.ok(watchers.some(w=>!w.disposed&&w.pattern.baseUri.fsPath===path.join(folder,'.vscode')));
    });
    test('missing extends recovery is watched; unused watchers are disposed',async()=>{
        const config=write('child/.vscode/tabaqac.jsonc','{"root":true,"extends":"../missing/base.jsonc"}');
        await merger.start();assert.equal(writes,0);
        write('child/missing/base.jsonc','{"editor.fontSize":22}');emit('create',path.join(folder,'missing'));
        await until(()=>values()['editor.fontSize']===22);
        const previous=watchers.filter(w=>!w.disposed&&w.pattern.baseUri.fsPath===path.join(folder,'missing'));
        assert.ok(previous.length);
        fs.writeFileSync(config,'{"root":true,"settings":{"editor.fontSize":23}}');await merger.reload();
        assert.ok(previous.every(w=>w.disposed));
    });
    test('original extension blocks writes even when not active and resumes after removal',async()=>{
        conflict=true;await merger.start();assert.equal(writes,0);
        assert.ok(messages.some(m=>m.includes('KalimahApps.tabaqa')));
        conflict=false;extensionChanged();await until(()=>values()['editor.fontSize']===15);
        conflict=true;write('.vscode/tabaqa.json','{"root":true,"settings":{"editor.fontSize":24}}');await merger.reload();
        assert.equal(values()['editor.fontSize'],15);
    });
    test('dirty, invalid output and unregistered settings prevent all writes',async()=>{
        dirty=true;await merger.start();assert.equal(writes,0);
        dirty=false;write('child/.vscode/settings.json','{');await merger.reload();assert.equal(writes,0);
        write('child/.vscode/settings.json','{}');write('child/.vscode/tabaqac.json','{"root":true,"settings":{"editor.fontSize":15,"unknown":1}}');await merger.reload();assert.equal(writes,0);
    });
    test('apply failure rolls back and stops automatic retry until explicit reload',async()=>{
        const config=write('child/.vscode/tabaqac.json','{"root":true,"settings":{"editor.fontSize":15,"editor.tabSize":3}}');
        failAt=2;await merger.start();assert.deepEqual(JSON.parse(JSON.stringify(values())),{});
        const count=writes;emit('change',config);await new Promise(r=>setTimeout(r,150));assert.equal(writes,count);
        failAt=0;await merger.reload();assert.equal(values()['editor.fontSize'],15);assert.equal(values()['editor.tabSize'],3);
    });
    test('deleting and recreating .vscode is detected by its parent watcher',async()=>{
        write('child/.vscode/tabaqac.json','{"root":true,"settings":{"editor.fontSize":26}}');
        await merger.start();
        fs.rmSync(path.join(folder,'.vscode'),{recursive:true});
        answer='No';emit('delete',path.join(folder,'.vscode'));
        await until(()=>prompts===1);
        write('child/.vscode/tabaqac.json','{"root":true,"settings":{"editor.fontSize":27}}');
        emit('create',path.join(folder,'.vscode'));await until(()=>values()['editor.fontSize']===27);
    });
    test('ordinary object settings preserve nested comments and replace omitted keys through guarded edits',async()=>{
        write('child/.vscode/settings.json','{"files.associations":{/*keep*/"*.old":"plaintext", "*.md":"plaintext"}, "editor.wordWrap":"on"}');
        write('child/.vscode/tabaqac.jsonc','{"root":true,"settings":{"files.associations":{"*.md":"markdown"}}}');
        await merger.start();
        assert.deepEqual(JSON.parse(JSON.stringify(values())),{'files.associations':{'*.md':'markdown'},'editor.wordWrap':'on'});
        assert.ok(fs.readFileSync(output,'utf8').includes('/*keep*/'));assert.equal(writes,1);
        assert.ok(messages.some(m=>m.includes('applied successfully')));
    });
    test('a target changed while opening the document is not overwritten',async()=>{
        write('child/.vscode/settings.json','{"files.associations":{"*.one":"plaintext"}}');
        write('child/.vscode/tabaqac.jsonc','{"root":true,"settings":{"files.associations":{"*.one":"markdown"}}}');
        onOpen=()=>{fs.writeFileSync(output,'{"files.associations":{"*.user":"json"}}');};
        await merger.start();assert.equal(writes,0);
        assert.deepEqual(JSON.parse(JSON.stringify(values())),{'files.associations':{'*.user':'json'}});
        assert.ok(messages.some(m=>m.includes('changed while opening output')));
    });
    test('dispose closes all watchers',async()=>{await merger.start();merger.dispose();assert.ok(watchers.every(w=>w.disposed));});
});
