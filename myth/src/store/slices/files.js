// Uploaded files and the Drive vault (metadata only; blobs live in fileStore.js).
import { uid } from '../helpers.js';

export const filesSlice = (set) => ({
  // ---------- files (meta only; blobs live in IndexedDB) ----------
  files: [],
  addFileMeta: (f) => set((s) => ({ files: [{ id: uid(), created: new Date().toISOString(), ...f }, ...s.files] })),
  updateFileMeta: (id, patch) => set((s) => ({ files: s.files.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
  deleteFileMeta: (id) =>
    set((s) => ({
      files: s.files.filter((f) => f.id !== id),
      learning: s.learning.map((l) => ((l.fileIds ?? []).includes(id) ? { ...l, fileIds: l.fileIds.filter((x) => x !== id) } : l)),
    })),

  // ---------- drive (private vault: screenshots, files, passwords, links) ----------
  drive: [],
  addDriveItem: (item) => {
    const it = {
      id: uid(), kind: 'file', title: '', pinned: false, tags: [],
      created: new Date().toISOString(), ...item,
    };
    set((s) => ({ drive: [it, ...s.drive] }));
    return it;
  },
  updateDriveItem: (id, patch) =>
    set((s) => ({ drive: s.drive.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),
  deleteDriveItem: (id) => set((s) => ({ drive: s.drive.filter((d) => d.id !== id) })),
});
