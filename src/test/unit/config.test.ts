import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { fileNames, mergeSettings, parseConfig, parseObject, parseSettings, displaySource } from '../../config';
import { loadConfig, newTrace, resolveReference } from '../../config-loader';
import { assertSettings } from '../assert-settings';
import { watchPlan } from '../../watch-plan';

suite('JSONC input contracts', () => {
    test('all comments, trailing commas, escaped strings and Unicode survive', () => {
        const text = '\ufeff{ // line\n "settings": {"url":"https://例.jp/a//b", "comment":"/*keep*/", "escaped":"\\\"\\\\", "list":[0,false,null,"",],}, /* block */ }';
        assertSettings(parseConfig(text, 'config').settings, { url: 'https://例.jp/a//b', comment: '/*keep*/', escaped: '"\\', list: [0,false,null,''] });
        assertSettings(parseSettings('{/*x*/"x":1,}', 'local.jsonc'), { x: 1 });
    });
    for (const invalid of ['', '// only', '/* only */', '{', '{"a":1} {}', "{'a':1}", '{a:1}', '{"a":0x11}', '{"a":NaN}', '{"a":Infinity}', '\ufeff\ufeff{}']) {
        test(`reject invalid syntax ${JSON.stringify(invalid)}`, () => assert.throws(() => parseObject(invalid, 'bad.jsonc'), /bad\.jsonc:.*line \d+, column \d+/));
    }
    for (const invalid of ['null','[]','{"root":1}','{"extends":""}','{"extends":false}','{"settings":null}','{"settings":[]}','{"settings":{"[js]":1}}','{"$schema":false}']) {
        test(`reject invalid type ${invalid}`, () => assert.throws(() => parseConfig(invalid, 'bad')));
    }
    test('optional fields, metadata, unknown fields and duplicate keys', () => {
        assertSettings(parseConfig('{}','empty').settings, {});
        const value = parseConfig('{"$schema":"old","unknown":1,"settings":{"x":1,"x":2}}','a');
        assertSettings(value.settings, { x: 2 });
        assert.equal(value.warnings.length,1);
        assertSettings(parseSettings('{"$schema":"old","editor.fontSize":14}', 'a'), { 'editor.fontSize':14 });
    });
    test('shallow object/array replacement, false/null and language key merging', () => {
        const high = parseSettings('{"x":{"a":1},"list":[1],"off":false,"nil":null,"[js][ts]":{"a":0}}','a');
        const low = parseSettings('{"x":{"b":2},"list":[2],"off":true,"nil":1,"[js][ts]":{"a":1,"b":2}}','b');
        assertSettings(mergeSettings(high,low), { x:{a:1},list:[1],off:false,nil:null,'[js][ts]':{a:0,b:2} });
    });
    test('prototype-like keys remain data and do not pollute objects', () => {
        const result = mergeSettings(parseSettings('{"__proto__":{"polluted":true},"constructor":4,"[js]":{"__proto__":5}}','x'), parseSettings('{"toString":3,"[js]":{"constructor":6}}','y'));
        assert.equal(Object.getPrototypeOf(result), null);
        assert.equal(Object.prototype.hasOwnProperty.call(result,'__proto__'),true);
        assertSettings(result, JSON.parse('{"__proto__":{"polluted":true},"constructor":4,"toString":3,"[js]":{"__proto__":5,"constructor":6}}'));
        assert.equal(({} as Record<string,unknown>).polluted, undefined);
    });
    test('diagnostics redact query values and credentials', () => {
        assert.equal(displaySource('https://name:secret@example.com/x.json?token=secret#x'), 'https://example.com/x.json?[redacted]');
    });
});

suite('Discovery and inheritance', () => {
    let root: string;
    const write = async (relative: string, text: string) => {
        const file = path.join(root,relative);
        await fs.mkdir(path.dirname(file),{recursive:true}); await fs.writeFile(file,text); return file;
    };
    setup(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(),'tabaqac-unit-')); });
    teardown(async () => { await fs.rm(root,{recursive:true,force:true}); });
    for (let mask=1; mask<8; mask++) {
        test(`file priority combination ${mask}`, async () => {
            const names = fileNames.filter((_,i) => mask & (1<<i));
            for (const name of names) { await write(`.vscode/${name}`,JSON.stringify({root:true,settings:{chosen:name}})); }
            const value = await loadConfig(root,path.join(root,'.vscode/settings.json'));
            assert.equal(value.settings.chosen,names[0]);
            assert.equal(value.trace.selected.length,1); assert.equal(value.trace.shadowed.length,names.length-1);
        });
    }
    test('invalid higher priority does not fall back',async () => {
        await write('.vscode/tabaqac.jsonc','{'); await write('.vscode/tabaqa.json','{"root":true,"settings":{"ok":1}}');
        await assert.rejects(loadConfig(root,path.join(root,'out.json')),/tabaqac\.jsonc/);
    });
    test('child legacy beats parent new; direct beats extends; root stops',async () => {
        await write('.vscode/tabaqac.jsonc','{"root":true,"settings":{"x":1,"parent":1}}');
        await write('child/.vscode/tabaqa.json','{"extends":"../base.jsonc","settings":{"x":3}}');
        await write('child/base.jsonc','{/*c*/"x":2,"base":2,}');
        const child = path.join(root,'child');
        const value = await loadConfig(child,path.join(child,'.vscode/settings.json'));
        assertSettings(value.settings,{x:3,base:2,parent:1});
        assert.equal(value.parentOnly,false); assert.equal(value.trace.selected.length,2);
        assert.equal(value.trace.files.size,7);
    });
    test('raw extends wrapper is not recursively interpreted',async () => {
        await write('.vscode/tabaqa.json','{"root":true,"extends":"../raw.json"}');
        await write('raw.json','{"settings":{"x":1},"extends":"absent.json"}');
        assertSettings((await loadConfig(root,path.join(root,'out.json'))).settings,{settings:{x:1},extends:'absent.json'});
    });
    test('missing dependency is traced and recovers when created',async () => {
        await write('.vscode/tabaqa.json','{"root":true,"extends":"../missing.jsonc","settings":{"x":3}}');
        const trace = newTrace();
        await assert.rejects(loadConfig(root,path.join(root,'out.json'),trace),/missing\.jsonc/);
        assert.ok(trace.files.has(path.join(root,'missing.jsonc')));
        await write('missing.jsonc','{"y":2}');
        assertSettings((await loadConfig(root,path.join(root,'out.json'))).settings,{x:3,y:2});
    });
    test('output self-reference including symlink is rejected',async () => {
        const output=await write('.vscode/settings.json','{"x":1}');
        await write('.vscode/tabaqa.json','{"root":true,"extends":"./sub/../settings.json"}');
        await assert.rejects(loadConfig(root,output),/output settings file/);
        if(process.platform!=='win32') {
            await fs.symlink(output,path.join(root,'alias.json'));
            await write('.vscode/tabaqa.json','{"root":true,"extends":"../alias.json"}');
            await assert.rejects(loadConfig(root,output),/output settings file/);
        }
    });
    test('HTTPS query uses shared JSONC parser; failure rejects whole candidate',async () => {
        await write('.vscode/tabaqa.json','{"root":true,"extends":"https://example.com/x.jsonc?v=1","settings":{"x":3}}');
        const value = await loadConfig(root,path.join(root,'out.json'),newTrace(),{remote:async url => {assert.equal(url,'https://example.com/x.jsonc?v=1'); return '{/*c*/"日本":true,}';}});
        assertSettings(value.settings,{x:3,'日本':true});
        await assert.rejects(loadConfig(root,path.join(root,'out.json'),newTrace(),{remote:async ()=>'null'}));
    });
    test('backslashes resolve relative to declaring .vscode; absolute paths retained',()=>{
        assert.equal(resolveReference('..\\base.jsonc',path.join(root,'.vscode')).value,path.join(root,'base.jsonc'));
        assert.equal(resolveReference(path.join(root,'base.json'),root).value,path.join(root,'base.json'));
        assert.throws(()=>resolveReference('http://example.com/a.json',root),/HTTPS/);
        assert.throws(()=>resolveReference('https://example.com/a.txt?x=.json',root),/pathname/);
    });
    test('watch plan detects missing .vscode without recursive root monitoring',async()=>{
        const target=path.join(root,'.vscode/tabaqac.jsonc');
        let plan=watchPlan([target]);
        assert.deepEqual([...plan.keys()],[root]); assert.ok(plan.get(root)?.has(path.join(root,'.vscode')));
        await fs.mkdir(path.join(root,'.vscode'));
        plan=watchPlan([target]);
        assert.deepEqual([...plan.keys()],[path.join(root,'.vscode'),root]); assert.ok(plan.get(path.join(root,'.vscode'))?.has(target));
    });
    test('parent-only and empty selection are distinct',async()=>{
        await write('.vscode/tabaqac.json','{"root":true,"settings":{}}');
        await fs.mkdir(path.join(root,'child'));
        const loaded=await loadConfig(path.join(root,'child'),path.join(root,'out.json'));
        assert.equal(loaded.parentOnly,true); assertSettings(loaded.settings,{});
    });
    for(const [level,relative] of [['0',''],['1','level1'],['2','level1/level2'],['2-1','level1/level2-1'],['3','level1/level2/level3']]) {
        test(`existing level ${level} fixture`,async()=>{
            const source=path.resolve(__dirname,'../../..','src/test');
            await fs.cp(path.join(source,'sample'),root,{recursive:true});
            const folder=path.join(root,relative);
            const actual=await loadConfig(folder,path.join(folder,'.vscode/settings.json'),newTrace(),{remote:async()=>fs.readFile(path.join(source,'fixtures/remote-settings.json'),'utf8')});
            assertSettings(actual.settings,JSON.parse(await fs.readFile(path.join(source,`fixtures/level-${level}-settings.json`),'utf8')));
        });
    }
});
