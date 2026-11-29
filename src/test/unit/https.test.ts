import * as assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { fetchSettings, Request } from '../../https-loader';

interface Reply { status?: number; location?: string; chunks?: Buffer[]; error?: boolean; aborted?: boolean; hang?: boolean; bodyError?: boolean; }
function fakeRequest(replies: Reply[]): Request {
    return ((url: URL, options: {signal:AbortSignal}, callback: (response: unknown)=>void)=>{
        const request=new EventEmitter();
        const reply=replies.shift(); assert.ok(reply);
        const abort=()=>request.emit('error',new Error('secret query must not leak'));
        options.signal.addEventListener('abort',abort,{once:true});
        process.nextTick(()=>{
            if(reply.hang){return;}
            options.signal.removeEventListener('abort',abort);
            if(reply.error){request.emit('error',new Error('https://host?token=secret'));return;}
            const response=Object.assign(new EventEmitter(),{statusCode:reply.status??200,headers:{location:reply.location},complete:!reply.aborted,resume:()=>{}});
            callback(response);
            if(reply.bodyError){response.emit('error',new Error('secret in response'));return;}
            if(reply.aborted){response.emit('aborted');return;}
            for(const chunk of reply.chunks??[]){response.emit('data',chunk);}
            response.emit('end');
        });
        return request;
    }) as unknown as Request;
}
suite('HTTPS transport',()=>{
    test('UTF-8 split across chunks is decoded only after concatenation',async()=>{
        const bytes=Buffer.from('{"日本":"字"}');
        const chunks=[bytes.subarray(0,4),bytes.subarray(4,5),bytes.subarray(5)];
        assert.equal(await fetchSettings('https://example.com/base.jsonc?q=1',undefined,fakeRequest([{chunks}])),bytes.toString());
    });
    test('follows relative HTTPS redirect',async()=>{
        assert.equal(await fetchSettings('https://example.com/base.json',undefined,fakeRequest([{status:302,location:'/new.json'},{chunks:[Buffer.from('{}')]}])),'{}');
    });
    for(const [name,replies] of Object.entries({status:[{status:404}],network:[{error:true}],aborted:[{aborted:true}],downgrade:[{status:302,location:'http://example.com/x.json'}],loop:Array(6).fill({status:302,location:'/again.json'})})) {
        test(`rejects ${name}`,async()=>assert.rejects(fetchSettings('https://example.com/base.json?secret=value',undefined,fakeRequest(replies)),e=>e instanceof Error&&!e.message.includes('value')));
    }
    for(const status of [404,302]) {
        test(`drained ${status} response errors are handled`,async()=>{
            const replies=status===302?[{status:302,location:'/next.json',bodyError:true},{chunks:[Buffer.from('{}')]}]:[{status:404,bodyError:true}];
            try { await fetchSettings('https://example.com/x.json',undefined,fakeRequest(replies)); }
            catch(e) {assert.ok(e instanceof Error);assert.ok(!e.message.includes('secret'));}
        });
    }
    test('total timeout also covers missing headers',async()=>{
        await assert.rejects(fetchSettings('https://example.com/x.json',undefined,fakeRequest([{hang:true}]),10),/timed out/);
    });
    test('already aborted request never opens a connection',async()=>{
        const controller=new AbortController();controller.abort();
        await assert.rejects(fetchSettings('https://example.com/x.json',controller.signal,fakeRequest([])),/cancelled/);
    });
});
