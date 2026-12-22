import test from 'node:test';
import assert from 'node:assert/strict';
import { getStoredDrawId, storeDrawId, clearStoredDrawId } from '../storage.js';

function fakeStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

test('guarda, recupera y limpia el último sorteo', () => {
  const storage = fakeStorage();
  assert.equal(getStoredDrawId(storage), null);
  storeDrawId(storage, 'sorteo-123');
  assert.equal(getStoredDrawId(storage), 'sorteo-123');
  clearStoredDrawId(storage);
  assert.equal(getStoredDrawId(storage), null);
});

test('funciona sin storage disponible', () => {
  assert.equal(getStoredDrawId(null), null);
  storeDrawId(null, 'sorteo-123');
  clearStoredDrawId(null);
});
