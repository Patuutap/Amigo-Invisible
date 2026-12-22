import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAssignments, normalizeName, shuffle, daysUntil } from '../draw.js';

const zeroCrypto = {
  getRandomValues(array) {
    array[0] = 0;
    return array;
  },
};

const participants = [
  { id: 'p1', name: 'Ana', claimedBy: 'u1' },
  { id: 'p2', name: 'Luis', claimedBy: 'u2' },
  { id: 'p3', name: 'Marta', claimedBy: 'u3' },
  { id: 'p4', name: 'José', claimedBy: 'u4' },
];

test('cada persona da y recibe un único regalo, sin autoasignaciones', () => {
  const assignments = generateAssignments(participants, zeroCrypto);
  assert.equal(assignments.length, participants.length);
  assert.equal(new Set(assignments.map((item) => item.ownerUid)).size, participants.length);
  assert.equal(new Set(assignments.map((item) => item.targetParticipantId)).size, participants.length);
  for (const assignment of assignments) {
    assert.notEqual(assignment.participantId, assignment.targetParticipantId);
    const target = participants.find((item) => item.id === assignment.targetParticipantId);
    assert.equal(assignment.targetName, target.name);
  }
});

test('funciona con dos participantes', () => {
  const assignments = generateAssignments(participants.slice(0, 2), zeroCrypto);
  assert.equal(assignments.length, 2);
  assert.notEqual(assignments[0].targetParticipantId, assignments[0].participantId);
  assert.notEqual(assignments[1].targetParticipantId, assignments[1].participantId);
});

test('rechaza menos de dos participantes', () => {
  assert.throws(() => generateAssignments(participants.slice(0, 1), zeroCrypto), /al menos dos/);
});

test('rechaza nombres elegidos por la misma identidad', () => {
  const duplicated = participants.map((participant) => ({ ...participant }));
  duplicated[1].claimedBy = duplicated[0].claimedBy;
  assert.throws(() => generateAssignments(duplicated, zeroCrypto), /duplicados/);
});

test('rechaza participantes que no han elegido su nombre', () => {
  const pending = participants.map((participant) => ({ ...participant }));
  pending[2].claimedBy = null;
  assert.throws(() => generateAssignments(pending, zeroCrypto), /haber elegido/);
});

test('rechaza nombres repetidos ignorando tildes y mayúsculas', () => {
  const duplicated = participants.map((participant) => ({ ...participant }));
  duplicated[1].name = '  JOSÉ ';
  duplicated[3].name = 'jose';
  assert.throws(() => generateAssignments(duplicated, zeroCrypto), /repetirse/);
});

test('shuffle no modifica la lista original', () => {
  const original = [...participants];
  shuffle(participants, zeroCrypto);
  assert.deepEqual(participants, original);
});

test('normalizeName ignora tildes, mayúsculas y espacios', () => {
  assert.equal(normalizeName('  JOSÉ '), 'jose');
  assert.equal(normalizeName('Ángel'), 'angel');
});

test('daysUntil calcula días futuros, hoy y fechas pasadas', () => {
  const now = new Date(2026, 11, 21, 12);
  assert.equal(daysUntil('2026-12-24', now), 3);
  assert.equal(daysUntil('2026-12-21', now), 0);
  assert.equal(daysUntil('2026-12-20', now), -1);
  assert.equal(daysUntil('fecha-invalida', now), null);
});
