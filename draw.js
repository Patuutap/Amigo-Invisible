export function normalizeName(name) {
  return name
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function randomInt(max, cryptoObject) {
  if (!cryptoObject?.getRandomValues) {
    throw new Error('Se necesita un generador aleatorio seguro');
  }
  const range = 0x100000000;
  const limit = Math.floor(range / max) * max;
  const value = new Uint32Array(1);
  do {
    cryptoObject.getRandomValues(value);
  } while (value[0] >= limit);
  return value[0] % max;
}

export function shuffle(items, cryptoObject = globalThis.crypto) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = randomInt(index + 1, cryptoObject);
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function daysUntil(dateString, now = new Date()) {
  const target = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return null;
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((targetDay - today) / 86400000);
}

export function generateAssignments(participants, cryptoObject = globalThis.crypto) {
  if (!Array.isArray(participants) || participants.length < 2) {
    throw new Error('Necesitas al menos dos participantes');
  }
  if (participants.length > 100) {
    throw new Error('El sorteo admite un máximo de 100 participantes');
  }

  const ids = new Set();
  const owners = new Set();
  const names = new Set();
  for (const participant of participants) {
    if (!participant.id || !participant.name || !participant.claimedBy) {
      throw new Error('Todos los participantes deben tener nombre y haber elegido su nombre');
    }
    if (ids.has(participant.id) || owners.has(participant.claimedBy)) {
      throw new Error('Hay participantes duplicados');
    }
    const normalized = normalizeName(participant.name);
    if (names.has(normalized)) {
      throw new Error('Los nombres no pueden repetirse');
    }
    ids.add(participant.id);
    owners.add(participant.claimedBy);
    names.add(normalized);
  }

  const shuffled = shuffle(participants, cryptoObject);
  return shuffled.map((participant, index) => {
    const target = shuffled[(index + 1) % shuffled.length];
    return {
      participantId: participant.id,
      ownerUid: participant.claimedBy,
      targetParticipantId: target.id,
      targetName: target.name,
    };
  });
}
