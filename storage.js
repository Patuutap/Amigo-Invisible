const STORAGE_KEY = 'amigo-invisible:lastDrawId';

export function getStoredDrawId(storage) {
  if (!storage) {
    return null;
  }
  try {
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeDrawId(storage, drawId) {
  if (!storage || !drawId) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, drawId);
  } catch {
    return;
  }
}

export function clearStoredDrawId(storage) {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}
