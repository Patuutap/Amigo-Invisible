import { auth, db, authSdk, firestoreSdk } from './firebase-bootstrap.js';
import { generateAssignments, normalizeName } from './draw.js';

const { onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword } = authSdk;
const {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} = firestoreSdk;

const $ = (id) => document.getElementById(id);
const state = {
  user: null,
  draw: null,
  drawId: new URLSearchParams(location.search).get('sorteo'),
  participants: [],
};

function showMessage(text, error = false) {
  const element = $('message');
  element.textContent = text;
  element.classList.toggle('error', error);
  element.hidden = !text;
}

function setUrlDraw() {
  const url = new URL(location.href);
  if (state.drawId) {
    url.searchParams.set('sorteo', state.drawId);
  } else {
    url.searchParams.delete('sorteo');
  }
  history.replaceState(null, '', url);
}

function isAdmin() {
  return Boolean(state.user && state.draw && state.user.uid === state.draw.adminUid);
}

function isPasswordUser() {
  return Boolean(state.user?.providerData.some((provider) => provider.providerId === 'password'));
}

async function loadDraw() {
  if (!state.drawId) {
    state.draw = null;
    state.participants = [];
    await render();
    return;
  }
  try {
    const snapshot = await getDoc(doc(db, 'draws', state.drawId));
    if (!snapshot.exists()) {
      state.draw = null;
      state.participants = [];
      showMessage('No existe ese sorteo.', true);
      await render();
      return;
    }
    state.draw = { id: snapshot.id, ...snapshot.data() };
    const participantsSnapshot = await getDocs(collection(db, 'draws', state.drawId, 'participants'));
    state.participants = participantsSnapshot.docs.map((participant) => ({
      id: participant.id,
      ...participant.data(),
    }));
    showMessage('');
    await render();
  } catch (error) {
    showMessage(error.message, true);
  }
}

function renderParticipants() {
  const list = $('participants');
  list.replaceChildren();
  for (const participant of state.participants) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = participant.name;
    item.append(name);

    if (state.draw.status === 'open' && state.user) {
      if (participant.claimedBy === state.user.uid) {
        const selected = document.createElement('span');
        selected.textContent = 'Tu nombre';
        item.append(selected);
      } else if (participant.claimedBy) {
        const claimed = document.createElement('span');
        claimed.textContent = 'Ya elegido';
        item.append(claimed);
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Elegir';
        button.addEventListener('click', () => claimParticipant(participant));
        item.append(button);
      }
    } else {
      const status = document.createElement('span');
      status.textContent = participant.claimedBy ? 'Elegido' : 'Sin elegir';
      item.append(status);
    }
    list.append(item);
  }
}

async function renderOwnResult() {
  const result = $('result');
  if (!state.draw || !state.user || state.draw.status !== 'drawn') {
    result.hidden = true;
    return;
  }
  const ownParticipant = state.participants.find((participant) => participant.claimedBy === state.user.uid);
  if (!ownParticipant) {
    result.hidden = true;
    return;
  }
  try {
    const snapshot = await getDoc(doc(db, 'draws', state.drawId, 'assignments', ownParticipant.id));
    if (snapshot.exists()) {
      $('result-text').textContent = `Te ha tocado regalar a: ${snapshot.data().targetName}`;
      result.hidden = false;
    } else {
      result.hidden = true;
    }
  } catch (error) {
    showMessage(error.message, true);
  }
}

async function render() {
  const hasDraw = Boolean(state.draw);
  $('draw-access').hidden = hasDraw;
  $('admin-login').hidden = isPasswordUser();
  $('admin-create').hidden = !(isPasswordUser() && !hasDraw);
  $('draw-panel').hidden = !hasDraw;

  if (hasDraw) {
    $('draw-title').textContent = state.draw.name;
    const status = state.draw.status === 'drawn' ? 'Sorteo realizado' : 'Sorteo abierto';
    $('draw-meta').textContent = `${state.draw.date} · Tope: ${state.draw.budget} € · ${status}`;
    const invite = `${location.origin}${location.pathname}?sorteo=${state.draw.id}`;
    $('invite').textContent = `Código: ${state.draw.id} · Enlace: ${invite}`;
    $('admin-actions').hidden = !isAdmin() || state.draw.status !== 'open';
    const allClaimed = state.participants.length >= 2 && state.participants.every((participant) => participant.claimedBy);
    $('generate-draw').disabled = !allClaimed;
    renderParticipants();
  }
  await renderOwnResult();
}

async function claimParticipant(participant) {
  if (!state.user) {
    return;
  }
  if (state.participants.some((item) => item.claimedBy === state.user.uid && item.id !== participant.id)) {
    showMessage('Ya has elegido un nombre.', true);
    return;
  }
  try {
    await updateDoc(doc(db, 'draws', state.drawId, 'participants', participant.id), {
      claimedBy: state.user.uid,
    });
    await loadDraw();
  } catch (error) {
    showMessage(error.message, true);
  }
}

$('draw-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = $('draw-code').value.trim();
  if (!code) {
    return;
  }
  state.drawId = code;
  setUrlDraw();
  loadDraw();
});

$('admin-login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, $('admin-email').value.trim(), $('admin-password').value);
    await loadDraw();
  } catch (error) {
    showMessage(error.message, true);
  }
});

$('create-draw-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isPasswordUser()) {
    showMessage('Entra como administrador con correo y contraseña.', true);
    return;
  }
  const names = $('draw-participants').value.split('\n').map((name) => name.trim()).filter(Boolean);
  if (names.length < 2 || names.length > 100) {
    showMessage('Añade entre 2 y 100 participantes.', true);
    return;
  }
  if (new Set(names.map(normalizeName)).size !== names.length) {
    showMessage('Los nombres no pueden repetirse.', true);
    return;
  }
  const budget = Number($('draw-budget').value);
  if (!Number.isFinite(budget) || budget < 0) {
    showMessage('Introduce un presupuesto válido.', true);
    return;
  }
  try {
    const drawReference = await addDoc(collection(db, 'draws'), {
      name: $('draw-name').value.trim(),
      date: $('draw-date').value,
      budget,
      currency: 'EUR',
      status: 'open',
      adminUid: state.user.uid,
      createdAt: serverTimestamp(),
    });
    const batch = writeBatch(db);
    for (const name of names) {
      const participantReference = doc(collection(db, 'draws', drawReference.id, 'participants'));
      batch.set(participantReference, {
        name,
        normalizedName: normalizeName(name),
        claimedBy: null,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    state.drawId = drawReference.id;
    setUrlDraw();
    await loadDraw();
    showMessage('Sorteo creado. Ya puedes compartir el enlace.');
  } catch (error) {
    showMessage(error.message, true);
  }
});

$('generate-draw').addEventListener('click', async () => {
  if (!isAdmin()) {
    return;
  }
  try {
    const assignments = generateAssignments(state.participants);
    const batch = writeBatch(db);
    for (const assignment of assignments) {
      batch.set(doc(db, 'draws', state.drawId, 'assignments', assignment.participantId), {
        ownerUid: assignment.ownerUid,
        targetParticipantId: assignment.targetParticipantId,
        targetName: assignment.targetName,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'draws', state.drawId), { status: 'drawn' });
    await batch.commit();
    await loadDraw();
    showMessage('Sorteo generado. Cada persona ya puede ver su asignación.');
  } catch (error) {
    showMessage(error.message, true);
  }
});

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  if (!user) {
    try {
      await signInAnonymously(auth);
    } catch (error) {
      showMessage(error.message, true);
    }
    return;
  }
  if (state.drawId) {
    await loadDraw();
  } else {
    await render();
  }
});
