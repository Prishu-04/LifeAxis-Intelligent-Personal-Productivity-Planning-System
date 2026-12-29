import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { enums } from '../src/domain/enums.ts';

const schema = readFileSync('DATABASE_SCHEMA.md', 'utf8');
const section = schema.split('### Enums')[1].split('## 2.')[0];
const documented = Object.fromEntries([...section.matchAll(/^\| (\w+) \| ([^|]+) \|/gm)]
  .filter(([, key]) => key !== 'Enum')
  .map(([, key, values]) => [key, values.replace(/ \([^)]+\)/g, '').split(', ')]));
assert.deepEqual(Object.fromEntries(Object.entries(enums).map(([key, value]) => [key, value.options])), documented);

const api = readFileSync('API_DOCUMENTATION.md', 'utf8');
assert.match(api, /\| GET \| \/health \| public \|/);
const routes = readdirSync('src/app/api/v1', { recursive: true })
  .map(path => path.replaceAll('\\', '/')).filter(path => path.endsWith('route.ts'));
assert.deepEqual(routes, ['health/route.ts'], 'Update the route contract inventory when adding endpoints');
assert.match(readFileSync('src/app/api/v1/health/route.ts', 'utf8'), /export function GET\(/);
assert.deepEqual(readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')), [],
  'Register migration checks with the first cloud migration');
console.log(`Verified ${Object.keys(enums).length} enums, GET /api/v1/health and empty migration inventory`);
