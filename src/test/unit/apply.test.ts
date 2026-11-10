import * as assert from 'node:assert/strict';
import { applySettings, ApplyError, SettingsTarget } from '../../settings-apply';
import { parseSettings } from '../../config';
import { assertSettings } from '../assert-settings';
import { ReloadQueue } from '../../reload-queue';

class Target implements SettingsTarget {
    values: Record<string,unknown> = {};
    calls: Array<[string,unknown]> = [];
    allow = true;
    registered = (key: string): boolean => key !== 'unknown';
    async preflight(): Promise<void> { if (!this.allow) { throw new Error('dirty or readonly output'); } }
    workspaceValue(key: string): unknown { return this.values[key]; }
    async update(key: string,value: unknown): Promise<void> {
        this.calls.push([key,value]);
        if (value === undefined) { delete this.values[key]; } else { this.values[key]=value; }
    }
}
suite('Settings application',()=>{
    test('preserves unrelated values and language keys; no global copying',async()=>{
        const target=new Target(); target.values={other:1,'[js]':{keep:true,change:1}};
        await applySettings(parseSettings('{"[js]":{"change":2},"x":false}','x'),target);
        assertSettings(target.values,{other:1,'[js]':{keep:true,change:2},x:false});
    });
    test('empty and unchanged inputs do not write or delete stale keys',async()=>{
        const target=new Target(); target.values={x:1};
        await applySettings({},target); await applySettings({x:1},target);
        assertSettings(target.values,{x:1}); assert.equal(target.calls.length,0);
    });
    test('unknown key after a valid key prevents all writes',async()=>{
        const target=new Target();
        await assert.rejects(applySettings({valid:1,unknown:2},target),/Unregistered setting/);
        assert.equal(target.calls.length,0);
        await assert.rejects(applySettings({'[js]':{unknown:1}},target),/Unregistered setting/);
    });
    test('dirty/readonly output and cancelled generation prevent writes',async()=>{
        const target=new Target(); target.allow=false;
        await assert.rejects(applySettings({x:1},target)); assert.equal(target.calls.length,0);
        target.allow=true; assert.equal(await applySettings({x:1},target,()=>false),false);
    });
    test('awaits every write, rolls back in reverse and removes initially absent keys',async()=>{
        const target=new Target(); target.values={first:10};
        const update=target.update.bind(target);
        target.update=async(key,value)=>{if(key==='third'){throw new Error('fault');} await update(key,value);};
        let error: ApplyError|undefined;
        try{await applySettings({first:1,second:2,third:3,fourth:4},target);}catch(e){error=e as ApplyError;}
        assert.ok(error instanceof ApplyError); assert.deepEqual(error.restored,['second','first']);
        assert.deepEqual(error.unrestored,[]); assertSettings(target.values,{first:10});
        assert.deepEqual(target.calls.map(c=>c[0]),['first','second','second','first']);
    });
    test('detects a rejected update that had already written',async()=>{
        const target=new Target(); const update=target.update.bind(target);
        target.update=async(key,value)=>{await update(key,value);if(value===2){throw new Error('after write');}};
        await assert.rejects(applySettings({x:1,y:2},target),error=>error instanceof ApplyError && error.restored.join(',')==='y,x');
        assertSettings(target.values,{});
    });
    test('rollback failure and simultaneous user edits remain visible',async()=>{
        const target=new Target(); const update=target.update.bind(target);
        target.update=async(key,value)=>{
            if(key==='third'){target.values.first=99;throw new Error('fault');}
            if(key==='second'&&value===undefined){throw new Error('rollback fault');}
            await update(key,value);
        };
        await assert.rejects(applySettings({first:1,second:2,third:3},target),e=>e instanceof ApplyError&&e.unrestored.join(',')==='second,first');
        assertSettings(target.values,{first:99,second:2});
    });
    test('failed language save with a dirty buffer is reported as unrestored',async()=>{
        const target=new Target() as Target & {pendingEdits:()=>boolean};
        let dirty=false;target.pendingEdits=()=>dirty;
        target.update=async()=>{dirty=true;throw new Error('save failed');};
        await assert.rejects(applySettings({'[js]':{'editor.tabSize':2}},target),e=>e instanceof ApplyError&&e.unrestored.includes('[js]'));
    });
    test('does not overwrite a value changed between plan and write',async()=>{
        const target=new Target(); let count=0;
        target.preflight=async()=>{if(++count===2){target.values.x=9;}};
        await assert.rejects(applySettings({x:1},target),/changed concurrently/);
        assertSettings(target.values,{x:9}); assert.equal(target.calls.length,0);
    });
});

suite('Reload serialization',()=>{
    test('rapid requests coalesce and an old remote response cannot start an apply',async()=>{
        let release!:()=>void; const delayed=new Promise<void>(r=>{release=r;});
        let entered!:()=>void; const first=new Promise<void>(r=>{entered=r;});
        const applied:number[]=[]; let count=0; const errors:unknown[]=[];
        const queue=new ReloadQueue(async current=>{const n=++count;if(n===1){entered();await delayed;}if(current()){applied.push(n);}},error=>errors.push(error));
        const a=queue.request(0); await first;
        const b=queue.request(0); const c=queue.request(0); release();
        await Promise.all([a,b,c]); queue.dispose();
        assert.deepEqual(applied,[2]); assert.equal(count,2); assert.deepEqual(errors,[]);
    });
    test('dispose cancels pending work',async()=>{
        let count=0; const queue=new ReloadQueue(async()=>{count++;},()=>{});
        const pending=queue.request(50); queue.dispose(); await pending;
        assert.equal(count,0);
    });
});
