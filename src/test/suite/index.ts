import Mocha from 'mocha';
import * as path from 'node:path';
export async function run(): Promise<void> {
    const mocha = new Mocha({ ui: 'tdd', timeout: 20000 });
    mocha.addFile(path.join(__dirname, 'extension.test.js'));
    await new Promise<void>((resolve, reject) => mocha.run(failures => failures ? reject(new Error(`${failures} tests failed`)) : resolve()));
}
