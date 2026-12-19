import { writeFileSync } from 'node:fs';
import { configOf, readDocument, claimOf, seedOf } from './config.js';
import { assertions } from './runner.js';
import { measure } from './classify.js';
import { verify } from './verify.js';

async function main([action, path, file, ...extra]) {
  if (!['find','verify','replay'].includes(action) || !file || extra.length) {
    throw Error('Usage: node src/cli.js find|verify|replay CONFIG WITNESS');
  }
  const config = configOf(readDocument(path));
  if (action !== 'find') return verify(config, claimOf(readDocument(file), config));

  const { search } = await import('./search.js');
  const result = search(seedOf(config), measure(config, performance.now() + 60000), config.candidateLimit);
  if (result.status !== 'candidate') return result;
  const witness = {
    adapter: 'node-assert-v1', config, expectedAssertion: assertions[config.scenario],
    retained: result.retained,
    observedRuns: result.observations.reduce((sum, row) => sum + row.runs, 0)
  };
  writeFileSync(file, JSON.stringify(witness, null, 2) + '\n', { flag: 'wx' });
  return { status: 'candidate', ...witness, observations: result.observations };
}

try {
  const report = await main(process.argv.slice(2));
  console.log(JSON.stringify(report, null, 2));
  if (!['candidate','verified'].includes(report.status)) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
