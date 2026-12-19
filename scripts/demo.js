import { configOf, readDocument } from '../src/config.js';
import { verify } from '../src/verify.js';

const config = configOf(readDocument('fixtures/configs/checkout.json'));
const witness = readDocument('fixtures/checkout.witness.json');
const report = verify(config, witness);
console.log('FlakeWitness  /  ' + config.target + '  /  ' + config.expectedError);
console.log('Retained  ' + witness.retained.join(' + '));
if (report.reproduction) {
  for (const row of [report.reproduction,...report.removals]) {
    console.log((row.removed ? 'Without ' + row.removed : 'Together').padEnd(32),
      row.verdict.toUpperCase(), row.runs + '/' + config.repeats);
  }
}
console.log(report.status + '  ·  npm run replay for full evidence');
if (report.status !== 'verified') process.exitCode = 1;
