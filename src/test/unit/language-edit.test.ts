import * as assert from 'node:assert/strict';
import { editLanguageBlock, saveLanguageEdit } from '../../language-edit';
import { parseObject } from '../../config';
import { assertSettings } from '../assert-settings';

suite('Language block comment preservation',()=>{
    test('single and compound language blocks keep unrelated comments and values',()=>{
        for(const block of ['[javascript]','[javascript][typescript]']) {
            const before=`{\n // top\n "other": 1, "${block}": {\n // keep tab comment\n "editor.tabSize": 3, /* keep inline */\n "editor.insertSpaces": true\n }\n}`;
            const after=editLanguageBlock(before,block,{'editor.tabSize':3,'editor.insertSpaces':false},false);
            for(const text of ['// top','// keep tab comment','/* keep inline */']) {assert.ok(after.includes(text));}
            assertSettings(parseObject(after,'out'),{other:1,[block]:{'editor.tabSize':3,'editor.insertSpaces':false}});
        }
    });
    test('saved multi-folder workspace targets settings only and supports rollback',()=>{
        const before='{"folders":[], "settings":{"[js]":{/*keep*/"editor.tabSize":3}}, "launch":{}}';
        const changed=editLanguageBlock(before,'[js]',{'editor.tabSize':3,'editor.insertSpaces':false},true);
        const restored=editLanguageBlock(changed,'[js]',{'editor.tabSize':3},true);
        assert.ok(restored.includes('/*keep*/'));
        assertSettings(parseObject(restored,'out'),parseObject(before,'out'));
    });
    test('checks BOM on disk while editing the decoded document', async () => {
        const bom = '\uFEFF';
        let text = '{}', disk = bom + text;
        const doc = {isDirty: false, version: 1, getText: () => text, save: async () => {
            disk = bom + text;
            doc.isDirty = false;
            return true;
        }};
        const apply = async (_before: string, after: string) => {
            text = after;
            doc.version++;
            doc.isDirty = true;
            return true;
        };
        await saveLanguageEdit(doc, 'value', [1], false, apply, async () => disk);
        assert.equal(disk, bom + text);
        const changed = async (before: string, after: string) => {
            disk = before;
            return apply(before, after);
        };
        await assert.rejects(saveLanguageEdit(doc, 'value', [2], false, changed, async () => disk), /changed on disk during edit/);
        assert.ok(doc.isDirty);
    });
    test('dirty documents are never edited or saved',async()=>{
        let calls=0;const doc={isDirty:true,version:1,getText:()=>'{}',save:async()=>{calls++;return true;}};
        await assert.rejects(saveLanguageEdit(doc,'[js]',{'editor.tabSize':2},false,async()=>{calls++;return true;}),/Unsaved edits/);
        assert.equal(calls,0);
    });
    test('an observed concurrent edit is left unsaved',async()=>{
        let text='{}', saved=0;const doc={isDirty:false,version:1,getText:()=>text,save:async()=>{saved++;return true;}};
        await assert.rejects(saveLanguageEdit(doc,'[js]',{'editor.tabSize':2},false,async(_before,after)=>{text=after+' ';doc.version+=2;doc.isDirty=true;return true;}),/Concurrent edit/);
        assert.equal(saved,0);
    });
    test('awaits edit and save, rejects refused edits and failed save',async()=>{
        let text='{}';const doc={isDirty:false,version:1,getText:()=>text,save:async()=>{doc.isDirty=false;return true;}};
        await saveLanguageEdit(doc,'[js]',{'editor.tabSize':2},false,async(_before,after)=>{text=after;doc.version++;doc.isDirty=true;return true;});
        assertSettings(parseObject(text,'out'),{'[js]':{'editor.tabSize':2}});
        await assert.rejects(saveLanguageEdit(doc,'[js]',{'editor.tabSize':3},false,async()=>false),/refused/);
        doc.save=async()=>false;
        await assert.rejects(saveLanguageEdit(doc,'[js]',{'editor.tabSize':3},false,async(_before,after)=>{text=after;doc.version++;doc.isDirty=true;return true;}),/Could not save/);
    });
});
