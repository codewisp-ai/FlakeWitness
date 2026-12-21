import { readFileSync } from 'node:fs';
import { verify } from '../src/verify.js';

const emit = value => process.stdout.write(JSON.stringify(value) + '\n');
try {
  const { config, witness } = JSON.parse(readFileSync(0, 'utf8'));
  if (witness) {
    emit(verify(config, witness));
  } else {
    const { find } = await import('../src/find.js');
    const result = find(config, probe => emit({ probe }));
    const verification = result.witness ? verify(config, result.witness) : null;
    let explanation = null;
    if (result.witness && verification?.status === 'verified') {
      const { explain } = await import('../src/explain.js');
      explanation = explain(config, result.witness);
    }
    emit({ config, ...result, verification, explanation });
  }
} catch {
  emit({ error: 'Invalid witness or configuration' });
}
