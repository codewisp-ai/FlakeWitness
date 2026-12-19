import { writeFileSync } from 'node:fs';
import { configOf, readDocument } from './config.js';
import { verify } from './verify.js';

const usage = 'Usage: node src/cli.js [--] find|verify|replay [--] CONFIG WITNESS\n' +
  'find creates a new file. verify and replay check a saved witness against a trusted local suite.';

async function main(args) {
  if (args.length === 1 && ['--help','-h'].includes(args[0])) return console.log(usage);
  let literal = args[0] === '--';
  if (literal) args.shift();
  const action = args.shift();
  if (!literal && args[0] === '--') { args.shift(); literal = true; }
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
