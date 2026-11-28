import { useEffect, useState } from 'react';
import { STORAGE_KEY, createState, restoreState, serializeState } from '../review/model.mjs';

// localStorage can throw (private mode, blocked storage). The app still works, it just won't save.
function load() {
  try {
    return { review: restoreState(localStorage.getItem(STORAGE_KEY) || '') || createState(), storageOk: true };
  } catch {
    return { review: createState(), storageOk: false };
  }
}

export default function useStoredReview() {
  const [initial] = useState(load);
  const [review, setReview] = useState(initial.review);
  const [storageOk, setStorageOk] = useState(initial.storageOk);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, serializeState(review)); } catch { setStorageOk(false); }
  }, [review]);

  return [review, setReview, storageOk];
}
