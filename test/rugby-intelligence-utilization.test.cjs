const test = require('node:test');
const assert = require('node:assert/strict');
const registry = require('../data/rugby/master-intelligence-v1/registry-index.json');
const ledger = require('../data/rugby/master-intelligence-v1/utilization-registry.json');
test('all canonical identifiers and pointers accounted for exactly once', () => {
  const sources = [...registry.rules, ...registry.master_rules];
  assert.equal(sources.length, 800);
  assert.equal(ledger.rows.length, sources.length);
  const rows = new Map(ledger.rows.map(r => [r.id,r]));
  assert.equal(rows.size, sources.length);
  for (const source of sources) {
    const row = rows.get(source.rule_id);
    assert.ok(row, source.rule_id);
    assert.equal(row.source, source.source_path);
    assert.equal(row.index, source.source_index);
    assert.equal(row.status, 'mapped');
    assert.equal(row.runtime, 'unverified');
  }
});
test('baseline audit cannot activate runtime rules', () => {
  assert.equal(ledger.runtimeActivation,false);
  assert.equal(ledger.packages.length,4);
  assert.equal(new Set(ledger.packages.map(p=>p.key)).size,4);
  for(const p of ledger.packages) assert.equal(p.runtime,'unverified');
});

test('ACR policy mentions match the actual policy documents', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const manifest = require('../data/rugby/master-intelligence-v1/recovery-manifest.json');
  const policies = Object.values(manifest).filter(v => v?.source_rule_count).map(v => v.path || v.paths[0]);
  assert.equal(policies.length, 11);
  const mentions = policies.map(p => [p, new Set(fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8').match(/\bACR-\d{3}\b/g) || [])]);
  for (const row of ledger.rows) {
    const expected = mentions.filter(([,ids]) => ids.has(row.id)).map(([p]) => p);
    assert.deepEqual(row.policyMentions, expected, row.id);
    if (row.id.startsWith('ACR-')) assert.ok(expected.length, row.id);
  }
});
