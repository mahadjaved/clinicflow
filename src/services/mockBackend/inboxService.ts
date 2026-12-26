/* Simulated inbox. Nothing here sends or receives Instagram messages. */
import { find, getDb, mutate, nextId, stamp, write } from "./database";
import type { Database } from "./types";

export const conversations = (db: Database) =>
  [...db.leads].sort((a, b) => (b.messages.at(-1)?.at ?? b.receivedAt).localeCompare(a.messages.at(-1)?.at ?? a.receivedAt));

export function markRead(leadId: string) {
  if (!getDb().leads.find((l) => l.id === leadId)?.unread) return;
  try {
    mutate((db) => void (find(db.leads, leadId, "Lead").unread = false));
  } catch {
    // Runs while the inbox renders. If storage is blocked the conversation must still open.
  }
}

/** Saves a reply in the demo thread only. It is never delivered. */
export const addDemoReply = (leadId: string, text: string) =>
  write((db) => {
    if (!text.trim()) throw new Error("Write a reply first.");
    find(db.leads, leadId, "Lead").messages.push({ id: nextId(db, "MSG"), from: "clinic", text: text.trim(), at: stamp(db) });
  });
