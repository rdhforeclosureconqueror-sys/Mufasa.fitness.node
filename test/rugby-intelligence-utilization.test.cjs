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
