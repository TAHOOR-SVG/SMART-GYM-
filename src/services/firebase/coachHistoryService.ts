import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { CoachMessage } from '../../types';
import { FirestoreCoachMessageDoc, OperationType } from '../../types/firebase';
import { db, handleFirestoreError } from './firebase';

function formatMessageTime(ts: unknown): string {
  if (ts && typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function subscribeCoachMessages(
  uid: string,
  onData: (messages: CoachMessage[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/coachMessages`;
  const q = query(
    collection(db, 'users', uid, 'coachMessages'),
    orderBy('createdAt', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CoachMessage[] = snapshot.docs.map((d) => {
        const data = d.data() as FirestoreCoachMessageDoc;
        return {
          id: data.messageId || d.id,
          sender: data.sender,
          content: typeof data.content === 'string' ? data.content : '',
          model: data.model ?? null,
          timestamp: formatMessageTime(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCoachMessageToDb(params: {
  uid: string;
  sender: 'user' | 'assistant' | 'system_notice';
  content: string;
  model?: string | null;
}): Promise<string> {
  if (!params.uid || typeof params.uid !== 'string') {
    throw new Error('Cannot save AI Coach message without an authenticated user ID.');
  }
  const safeContent =
    typeof params.content === 'string' ? params.content.trim().slice(0, 4000) : '';
  if (!safeContent) {
    throw new Error('Cannot save an empty AI Coach message.');
  }

  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${params.uid}/coachMessages/${messageId}`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'coachMessages', messageId), {
      messageId,
      uid: params.uid,
      sender: params.sender,
      content: safeContent,
      model: params.model ?? null,
      createdAt: serverTimestamp(),
    });
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearCoachMessagesInDb(uid: string): Promise<void> {
  const path = `users/${uid}/coachMessages`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'coachMessages'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCoachMessageInDb(uid: string, messageId: string): Promise<void> {
  const path = `users/${uid}/coachMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'coachMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
