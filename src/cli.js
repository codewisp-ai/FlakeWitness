import { writeFileSync } from 'node:fs';
import { configOf, readBytes, readDocument } from './config.js';
import { verify } from './verify.js';

const usage = 'Usage: node src/cli.js [--] find|verify|replay [--] CONFIG WITNESS\n' +
  '       node src/cli.js draft [--] JUNIT_XML TARGET_TEST_NAME OUTPUT_CONFIG\n' +
  'find creates a new file. verify and replay check a saved witness against a trusted local suite.';

async function main(args) {
  if (args.length === 1 && ['--help','-h'].includes(args[0])) return console.log(usage);
  let literal = args[0] === '--';
  if (literal) args.shift();
  const action = args.shift();
  if (!literal && args[0] === '--') { args.shift(); literal = true; }
  if (action === 'draft' && args.length === 3 && (literal || args.every(arg => !arg.startsWith('-')))) {
    const { draft } = await import('./junit.js');
    const result = draft(readBytes(args[0]), args[1]);
    writeFileSync(args[2], JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    return console.log('Draft saved. Fill in adapter, suite and env before running find.');
  }
  if (!['find','verify','replay'].includes(action) || args.length !== 2 ||
      (!literal && args.some(arg => arg.startsWith('-')))) throw Error(usage);
  const [path, file] = args;
  const config = configOf(readDocument(path));
  let report;
  if (action === 'find') {
    const { find } = await import('./find.js');
    report = find(config);
    if (report.witness) writeFileSync(file, JSON.stringify(report.witness, null, 2) + '\n', { flag: 'wx' });
  } else {
    report = verify(config, readDocument(file));
  }
  console.log(JSON.stringify(report, null, 2));
  if (!['candidate','verified'].includes(report.status)) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
