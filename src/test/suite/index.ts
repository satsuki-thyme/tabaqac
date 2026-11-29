import Mocha from 'mocha';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
export async function run(): Promise<void> {
    const mocha = new Mocha({ ui: 'tdd', timeout: 30000 });
    mocha.addFile(path.join(__dirname, 'extension.test.js'));
    const results: Array<{name:string;status:string;message?:string}> = [];
    await new Promise<void>((resolve, reject) => {
        const runner=mocha.run(failures => {
            const output=process.env.TABAQAC_TEST_ROOT;
            const finish=async()=>{
                if(output){await fs.writeFile(path.join(output,'host-results.json'),JSON.stringify({failures,stats:runner.stats,tests:results},null,2));}
                if(failures){reject(new Error(`${failures} tests failed`));}else{resolve();}
            };
            void finish().catch(reject);
        });
        runner.on('pass',test=>results.push({name:test.fullTitle(),status:'pass'}));
        runner.on('fail',(test,error)=>results.push({name:test.fullTitle(),status:'fail',message:error.message}));
    });
}
