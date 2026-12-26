import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  Unsubscribe
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { ProjectMeeting } from '../../types';

// Firestore rejects explicit `undefined` property values; strip them recursively while preserving arrays/nulls.
function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

export const meetingRepository = {
  async getMeetings(projectId: string): Promise<ProjectMeeting[]> {
    try {
      const snap = await getDocs(collection(db, 'projects', projectId, 'meetings'));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ProjectMeeting));
    } catch (err) {
      console.warn(`[meetingRepository] getMeetings(${projectId}) error:`, err);
      return [];
    }
  },

  async saveMeeting(projectId: string, meeting: ProjectMeeting): Promise<void> {
    const ref = doc(db, 'projects', projectId, 'meetings', meeting.id);
    await setDoc(ref, sanitizeForFirestore({
      ...meeting,
      updatedAt: serverTimestamp()
    }), { merge: true });
  },

  async updateMeeting(projectId: string, meetingId: string, updates: Partial<ProjectMeeting>): Promise<void> {
    const ref = doc(db, 'projects', projectId, 'meetings', meetingId);
    await setDoc(ref, sanitizeForFirestore({
      ...updates,
      updatedAt: serverTimestamp()
    }), { merge: true });
  },

  async toggleActionItem(
    projectId: string,
    meetingId: string,
    actionItemId: string,
    done: boolean,
    currentMeeting: ProjectMeeting
  ): Promise<ProjectMeeting> {
    const updatedActionItems = currentMeeting.actionItems.map((item) =>
      item.id === actionItemId
        ? { ...item, done, status: done ? ('done' as const) : ('open' as const) }
        : item
    );

    const ref = doc(db, 'projects', projectId, 'meetings', meetingId);
    await updateDoc(ref, {
      actionItems: sanitizeForFirestore(updatedActionItems),
      updatedAt: serverTimestamp()
    });

    return {
      ...currentMeeting,
      actionItems: updatedActionItems
    };
  },

  async deleteMeeting(projectId: string, meetingId: string): Promise<void> {
    try {
      const ref = doc(db, 'projects', projectId, 'meetings', meetingId);
      await deleteDoc(ref);
    } catch (err) {
      console.warn(`[meetingRepository] deleteMeeting(${projectId}, ${meetingId}) error:`, err);
    }
  },

  subscribeToMeetings(projectId: string, callback: (meetings: ProjectMeeting[]) => void): Unsubscribe {
    const coll = collection(db, 'projects', projectId, 'meetings');
    return onSnapshot(
      coll,
      (snap) => {
        const meetings = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ProjectMeeting));
        callback(meetings);
      },
      (err) => {
        console.warn(`[meetingRepository] Subscription error for ${projectId}:`, err);
      }
    );
  }
};
