/* Lead conversations. Nothing here sends or receives Instagram messages. */
import { find, nextId, stamp, command } from "./kernel";
import type { Database } from "./types";

export const conversations = (db: Database) =>
  [...db.leads].sort((a, b) => (b.messages.at(-1)?.at ?? b.receivedAt).localeCompare(a.messages.at(-1)?.at ?? a.receivedAt));

export const markRead = command("markRead", (leadId: string) => (db: Database) => void (find(db.leads, leadId, "Lead").unread = false), { instant: true });

/** Adds a reply to the saved conversation. It is never delivered to Instagram. */
export const addReply = command("addReply", (leadId: string, text: string) =>
  (db: Database) => {
    if (!text.trim()) throw new Error("Write a reply first.");
    find(db.leads, leadId, "Lead").messages.push({ id: nextId(db, "MSG"), from: "clinic", text: text.trim(), at: stamp(db) });
  });
