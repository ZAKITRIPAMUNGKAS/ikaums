import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginDestination } from '../src/lib/login-destination.ts';

test('anggota kembali ke direktori yang diminta', () => {
  assert.equal(loginDestination('member', '/direktori'), '/direktori');
});

test('tujuan di luar peran dan origin tidak digunakan setelah login', () => {
  for (const next of ['/admin', '//example.test', 'https://example.test', '/\\example.test', '/direktori?next=//example.test']) {
    assert.equal(loginDestination('member', next), '/app');
  }
  assert.equal(loginDestination('admin', '/app'), '/admin');
  assert.equal(loginDestination('admin', null), '/admin');
});
