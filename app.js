import { auth, db, authSdk, firestoreSdk } from './firebase-bootstrap.js';
import { generateAssignments, normalizeName, daysUntil } from './draw.js';

const { onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword } = authSdk;
const {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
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
  ownWishlist: null,
  recipientWishlist: null,
  confettiDrawId: null,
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

function getOwnParticipant() {
  if (!state.user) {
    return null;
  }
  return state.participants.find((participant) => participant.claimedBy === state.user.uid) || null;
}

function getInviteLink() {
  return `${location.origin}${location.pathname}?sorteo=${state.draw.id}`;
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

    if (isAdmin() && state.draw.status === 'open') {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'danger';
      remove.textContent = 'Quitar';
      remove.addEventListener('click', () => removeParticipant(participant));
      item.append(remove);
    }
    list.append(item);
  }
}

function renderListItems(list, items, onRemove) {
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Aún no hay ideas.';
    list.append(empty);
    return;
  }
  items.forEach((item, index) => {
    const row = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = item;
    row.append(text);
    if (onRemove) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'danger';
      remove.textContent = 'Quitar';
      remove.addEventListener('click', () => onRemove(index));
      row.append(remove);
    }
    list.append(row);
  });
}

function renderOwnWishlist() {
  const items = state.ownWishlist?.items || [];
  renderListItems($('wishlist-items'), items, (index) => removeWishlistItem(index));
}

function renderRecipientWishlist(name) {
  const panel = $('recipient-wishlist');
  if (!state.recipientWishlist) {
    panel.hidden = true;
    return;
  }
  $('recipient-wishlist-title').textContent = `Lista de deseos de ${name}`;
  renderListItems($('recipient-wishlist-items'), state.recipientWishlist.items || []);
  panel.hidden = false;
}

async function renderPrivateArea() {
  const result = $('result');
  const wishlistPanel = $('wishlist-panel');
  result.hidden = true;
  $('recipient-wishlist').hidden = true;
  const ownParticipant = getOwnParticipant();
  if (!state.draw || !state.user || !ownParticipant) {
    wishlistPanel.hidden = true;
    state.ownWishlist = null;
    state.recipientWishlist = null;
    return;
  }

  wishlistPanel.hidden = false;
  try {
    const snapshot = await getDoc(doc(db, 'draws', state.drawId, 'wishlists', ownParticipant.id));
    state.ownWishlist = snapshot.exists() ? snapshot.data() : { ownerUid: state.user.uid, giverUid: null, items: [] };
  } catch {
    state.ownWishlist = { ownerUid: state.user.uid, giverUid: null, items: [] };
  }
  renderOwnWishlist();

  if (state.draw.status !== 'drawn') {
    state.recipientWishlist = null;
    return;
  }

  try {
    const assignmentSnapshot = await getDoc(doc(db, 'draws', state.drawId, 'assignments', ownParticipant.id));
    if (!assignmentSnapshot.exists()) {
      return;
    }
    const assignment = assignmentSnapshot.data();
    $('result-text').textContent = `Te ha tocado regalar a: ${assignment.targetName}`;
    result.hidden = false;
    if (state.confettiDrawId !== state.draw.id) {
      launchConfetti();
      state.confettiDrawId = state.draw.id;
    }
    try {
      const recipientSnapshot = await getDoc(doc(db, 'draws', state.drawId, 'wishlists', assignment.targetParticipantId));
      state.recipientWishlist = recipientSnapshot.exists() ? recipientSnapshot.data() : { items: [] };
    } catch {
      state.recipientWishlist = { items: [] };
    }
    renderRecipientWishlist(assignment.targetName);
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
    const days = daysUntil(state.draw.date);
    $('countdown').textContent = days === null ? '' : days > 0 ? `Faltan ${days} días` : days === 0 ? '¡Es hoy!' : 'La fecha ya pasó';
    $('invite').textContent = `Código: ${state.draw.id} · Enlace: ${getInviteLink()}`;
    $('admin-actions').hidden = !isAdmin() || state.draw.status !== 'open';
    if (isAdmin() && state.draw.status === 'open') {
      $('edit-draw-name').value = state.draw.name;
      $('edit-draw-date').value = state.draw.date;
      $('edit-draw-budget').value = state.draw.budget;
    }
    const allClaimed = state.participants.length >= 2 && state.participants.every((participant) => participant.claimedBy);
    $('generate-draw').disabled = !allClaimed;
    renderParticipants();
  }
  await renderPrivateArea();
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

async function removeParticipant(participant) {
  if (!isAdmin() || !confirm(`¿Quitar a ${participant.name} del sorteo?`)) {
    return;
  }
  try {
    await deleteDoc(doc(db, 'draws', state.drawId, 'participants', participant.id));
    await loadDraw();
  } catch (error) {
    showMessage(error.message, true);
  }
}

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    showMessage(message);
  } catch {
    showMessage('No se pudo copiar al portapapeles.', true);
  }
}

function launchConfetti() {
  const container = $('confetti');
  container.replaceChildren();
  const colors = ['#f4d35e', '#ef8354', '#5fbf9f', '#e86a92', '#ffffff'];
  for (let index = 0; index < 40; index += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[index % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.6}s`;
    container.append(piece);
  }
  setTimeout(() => container.replaceChildren(), 3500);
}

async function saveWishlistItems(items) {
  const ownParticipant = getOwnParticipant();
  if (!ownParticipant || !state.user) {
    return;
  }
  const wishlistReference = doc(db, 'draws', state.drawId, 'wishlists', ownParticipant.id);
  await setDoc(wishlistReference, {
    ownerUid: state.user.uid,
    giverUid: state.ownWishlist?.giverUid || null,
    items,
  }, { merge: true });
  state.ownWishlist = { ...(state.ownWishlist || {}), ownerUid: state.user.uid, items };
  renderOwnWishlist();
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

$('edit-draw-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin()) {
    return;
  }
  const budget = Number($('edit-draw-budget').value);
  if (!Number.isFinite(budget) || budget < 0) {
    showMessage('Introduce un presupuesto válido.', true);
    return;
  }
  try {
    await updateDoc(doc(db, 'draws', state.drawId), {
      name: $('edit-draw-name').value.trim(),
      date: $('edit-draw-date').value,
      budget,
    });
    await loadDraw();
    showMessage('Sorteo actualizado.');
  } catch (error) {
    showMessage(error.message, true);
  }
});

$('add-participant-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin()) {
    return;
  }
  const name = $('new-participant-name').value.trim();
  const normalizedName = normalizeName(name);
  if (!name) {
    return;
  }
  if (state.participants.length >= 100) {
    showMessage('El sorteo admite un máximo de 100 participantes.', true);
    return;
  }
  if (state.participants.some((participant) => participant.normalizedName === normalizedName)) {
    showMessage('Ese nombre ya está en la lista.', true);
    return;
  }
  try {
    await addDoc(collection(db, 'draws', state.drawId, 'participants'), {
      name,
      normalizedName,
      claimedBy: null,
      createdAt: serverTimestamp(),
    });
    $('new-participant-name').value = '';
    await loadDraw();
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
      const target = state.participants.find((participant) => participant.id === assignment.targetParticipantId);
      batch.set(doc(db, 'draws', state.drawId, 'wishlists', assignment.targetParticipantId), {
        ownerUid: target.claimedBy,
        giverUid: assignment.ownerUid,
      }, { merge: true });
    }
    batch.update(doc(db, 'draws', state.drawId), { status: 'drawn' });
    await batch.commit();
    await loadDraw();
    showMessage('Sorteo generado. Cada persona ya puede ver su asignación.');
  } catch (error) {
    showMessage(error.message, true);
  }
});

$('copy-invite').addEventListener('click', () => copyText(getInviteLink(), 'Enlace de invitación copiado.'));
$('copy-code').addEventListener('click', () => copyText(state.draw.id, 'Código copiado.'));

$('add-wishlist-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = $('wishlist-item');
  const item = input.value.trim();
  const items = state.ownWishlist?.items || [];
  if (!item) {
    return;
  }
  if (items.length >= 20) {
    showMessage('Puedes añadir un máximo de 20 ideas.', true);
    return;
  }
  try {
    await saveWishlistItems([...items, item]);
    input.value = '';
  } catch (error) {
    showMessage(error.message, true);
  }
});

function removeWishlistItem(index) {
  const items = (state.ownWishlist?.items || []).filter((_, itemIndex) => itemIndex !== index);
  saveWishlistItems(items).catch((error) => showMessage(error.message, true));
}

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
