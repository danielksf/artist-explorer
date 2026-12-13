// The saved list, kept in the browser's localStorage (it survives refreshes).
//
// Each saved artist is stored as:
//   { id, name, picture, status: "to-listen" | "listened", savedAt: "2026-12-13T12:00:00.000Z" }
//
// Nothing else is stored. Anything unreadable or malformed is ignored rather than crashing.

const KEY = "artistExplorer.saved";
const STATUSES = ["to-listen", "listened"];

let fallback = null;       // in-memory list, used only if the browser won't let us use localStorage
let persistent = true;     // false when the list can't be kept after the tab closes

// Does an entry from storage look right? Fix small problems, drop broken entries.
function clean(entry) {
  if (!entry || typeof entry !== "object") return null;
  const id = Number(entry.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  if (typeof entry.name !== "string" || !entry.name.trim()) return null;
  return {
    id,
    name: entry.name,
    picture: typeof entry.picture === "string" ? entry.picture : "",
    status: STATUSES.includes(entry.status) ? entry.status : "to-listen",
    savedAt: typeof entry.savedAt === "string" ? entry.savedAt : new Date(0).toISOString(),
  };
}

function readAll() {
  if (fallback) return fallback;
  let raw;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    persistent = false;               // storage is blocked (e.g. some private modes)
    fallback = [];
    return fallback;
  }
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data.map(clean).filter(Boolean) : [];
  } catch {
    return [];                        // corrupted text: start with an empty list
  }
}

function writeAll(list) {
  if (fallback) { fallback = list; return; }
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    persistent = false;               // storage full or blocked: keep the list for this visit only
    fallback = list;
  }
}

export const canPersist = () => { readAll(); return persistent; };

// All saved artists, newest first.
export const getSaved = () => readAll();

// A quick lookup of id -> status, for showing "Saved" / "Listened" tags.
export function getStatusMap() {
  return new Map(readAll().map((e) => [e.id, e.status]));
}

export const isSaved = (id) => readAll().some((e) => e.id === Number(id));

export function saveArtist({ id, name, picture }) {
  const list = readAll().filter((e) => e.id !== Number(id));
  list.unshift({ id: Number(id), name, picture, status: "to-listen", savedAt: new Date().toISOString() });
  writeAll(list);
}

// Returns what was removed and where it was, so the caller can offer "Undo".
export function removeArtist(id) {
  const list = readAll();
  const index = list.findIndex((e) => e.id === Number(id));
  if (index < 0) return null;
  const [entry] = list.splice(index, 1);
  writeAll(list);
  return { entry, index };
}

export function restoreArtist(entry, index) {
  const list = readAll().filter((e) => e.id !== entry.id);
  list.splice(Math.min(index, list.length), 0, entry);
  writeAll(list);
}

export function setStatus(id, status) {
  if (!STATUSES.includes(status)) return;
  writeAll(readAll().map((e) => (e.id === Number(id) ? { ...e, status } : e)));
}

// ---- backup: save the list to a file, or load one back in ----

const BACKUP_APP = "follow-the-sound";
const MAX_BACKUP_BYTES = 2_000_000;      // a real list is a few KB; refuse anything wildly bigger
const MAX_BACKUP_ARTISTS = 5000;

// The whole saved list as text for a .json file.
export function exportSaved() {
  return JSON.stringify({ app: BACKUP_APP, version: 1, exportedAt: new Date().toISOString(), saved: readAll() }, null, 2);
}

// Add the artists from a backup. Artists you already have are left exactly as they are
// (nothing is overwritten or removed). Returns { added, skipped } or { error } if the text isn't a backup.
export function importSaved(text) {
  if (typeof text !== "string" || text.length > MAX_BACKUP_BYTES) return { error: "That file is too big to be a backup." };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "That doesn’t look like a backup file." };
  }
  const items = Array.isArray(data) ? data : data && Array.isArray(data.saved) ? data.saved : null;
  if (!items) return { error: "That doesn’t look like a backup file." };
  if (items.length > MAX_BACKUP_ARTISTS) return { error: "That file has too many artists to be a backup." };

  const list = readAll();
  const have = new Set(list.map((e) => e.id));
  let added = 0;
  for (const item of items) {
    const entry = clean(item);
    if (!entry || have.has(entry.id)) continue;
    have.add(entry.id);
    list.push(entry);
    added++;
  }
  list.sort((a, b) => (b.savedAt > a.savedAt ? 1 : b.savedAt < a.savedAt ? -1 : 0));   // newest first, like normal
  if (added) writeAll(list);
  return { added, skipped: items.length - added };
}

// ---- a small preference: hide artists you've already saved from "Similar artists" ----
const HIDE_KEY = "artistExplorer.hideKnown";

export function getHideKnown() {
  try {
    return localStorage.getItem(HIDE_KEY) !== "false";   // on unless you turned it off
  } catch {
    return true;
  }
}

export function setHideKnown(value) {
  try {
    localStorage.setItem(HIDE_KEY, value ? "true" : "false");
  } catch {
    // Can't remember it; it will simply be on again next time.
  }
}
