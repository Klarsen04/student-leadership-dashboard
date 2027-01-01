// One opt-in file per signed-in account. The gallery can exceed localStorage
// limits, and its previews must never be sent with the planner document.
export function galleryFile(owner, action, file) {
  return new Promise((resolve, reject) => {
    if (!owner) return reject(new Error("Sign in to keep a gallery."));
    const open = indexedDB.open("leadora-ra-gallery", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("files", action === "read" ? "readonly" : "readwrite");
        const store = tx.objectStore("files");
        const request =
          action === "read"
            ? store.get(owner)
            : action === "forget"
              ? store.delete(owner)
              : store.put(file, owner);
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
