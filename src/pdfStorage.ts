// PDF bytes and optional cover images are stored locally in IndexedDB.
import { trackOfflineTask } from "./offlineDatabase";
const DB_NAME = "goodnotes-pdf-db";
const STORE_NAME = "pdfs";
const PDF_CHUNK_STORE = "pdf-chunks";
const PDF_CHUNK_SIZE = 4 * 1024 * 1024;
const DB_VERSION = 4;
const COVER_STORE_NAME = "cover-images";
type GoodnotesPdfBridge = Window & {
  goodnotes?: {
    readPdfFromPath?: (path: string) => Promise<Uint8Array | ArrayBuffer | null>;
  };
};

function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      if (!db.objectStoreNames.contains(PDF_CHUNK_STORE)) db.createObjectStore(PDF_CHUNK_STORE);
      if (!db.objectStoreNames.contains(COVER_STORE_NAME)) db.createObjectStore(COVER_STORE_NAME);
      if (!db.objectStoreNames.contains("app-data")) db.createObjectStore("app-data");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open PDF database"));
  });
}

type PdfChunkManifest = {
  __goodnotesChunkedPdf: true;
  size: number;
  chunks: number;
  status: "writing" | "ready";
};

function runTransaction(db: IDBDatabase, stores: string | string[], mode: IDBTransactionMode, action: (transaction: IDBTransaction) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    action(tx);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("PDF database transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("PDF database transaction was aborted"));
  });
}

export function savePdfBytes(
  notebookId: number,
  bytes: Uint8Array,
  onProgress?: (percentage: number) => void,
): Promise<void> {
  return trackOfflineTask((async () => {
  const db = await openPdfDatabase();
  const key = String(notebookId);
  const chunkCount = Math.ceil(bytes.byteLength / PDF_CHUNK_SIZE);
  const manifest: PdfChunkManifest = {
    __goodnotesChunkedPdf: true,
    size: bytes.byteLength,
    chunks: chunkCount,
    status: "writing",
  };
  try {
    // Mark the import as incomplete first. A crash mid-import can therefore
    // never make a partial PDF appear as a successfully imported book.
    await runTransaction(db, [STORE_NAME], "readwrite", (tx) => {
      tx.objectStore(STORE_NAME).put(manifest, key);
    });
    onProgress?.(0);
    for (let index = 0; index < chunkCount; index += 1) {
      const start = index * PDF_CHUNK_SIZE;
      const chunk = bytes.slice(start, Math.min(bytes.byteLength, start + PDF_CHUNK_SIZE));
      await runTransaction(db, [PDF_CHUNK_STORE], "readwrite", (tx) => {
        tx.objectStore(PDF_CHUNK_STORE).put(chunk, `${key}:${index}`);
      });
      onProgress?.(Math.round(((index + 1) / Math.max(1, chunkCount)) * 100));
    }
    manifest.status = "ready";
    await runTransaction(db, [STORE_NAME], "readwrite", (tx) => {
      tx.objectStore(STORE_NAME).put(manifest, key);
    });
    onProgress?.(100);
  } catch (error) {
    try {
      await runTransaction(db, [STORE_NAME, PDF_CHUNK_STORE], "readwrite", (tx) => {
        tx.objectStore(STORE_NAME).delete(key);
        for (let index = 0; index < chunkCount; index += 1) {
          tx.objectStore(PDF_CHUNK_STORE).delete(`${key}:${index}`);
        }
      });
    } catch (cleanupError) {
      console.error("Could not clean up an incomplete PDF import:", cleanupError);
    }
    throw error;
  } finally {
    db.close();
  }
  })());
}

export async function loadPdfBytes(notebookId: number, pdfPath?: string): Promise<Uint8Array | null> {
  // Prefer the Electron file path, but a missing file or a rejected bridge call
  // must never prevent the IndexedDB copy from being tried.
  if (pdfPath) {
    try {
      const bridge = (window as GoodnotesPdfBridge).goodnotes;
      if (bridge?.readPdfFromPath) {
        const diskBytes = await bridge.readPdfFromPath(pdfPath);
        if (diskBytes) {
          const bytes = diskBytes instanceof Uint8Array ? diskBytes : new Uint8Array(diskBytes);
          if (bytes.byteLength > 0) return bytes;
        }
      }
    } catch (error) {
      console.warn("Could not read PDF from its Electron path; trying IndexedDB:", error);
    }
  }

  try {
    const db = await openPdfDatabase();
    try {
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).get(String(notebookId));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Could not read PDF metadata"));
      });
      if (stored instanceof Uint8Array) return stored;
      if (stored instanceof ArrayBuffer) return new Uint8Array(stored);
      if (ArrayBuffer.isView(stored)) {
        const view = stored as ArrayBufferView;
        return new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
      }
      if (stored && typeof stored === "object" && "__goodnotesChunkedPdf" in stored) {
        const manifest = stored as PdfChunkManifest;
        if (manifest.status !== "ready" || !Number.isFinite(manifest.size) || !Number.isFinite(manifest.chunks)) return null;
        const chunks = await new Promise<Uint8Array[]>((resolve, reject) => {
          const tx = db.transaction(PDF_CHUNK_STORE, "readonly");
          const store = tx.objectStore(PDF_CHUNK_STORE);
          const values: Uint8Array[] = [];
          let remaining = manifest.chunks;
          if (remaining === 0) { resolve([]); return; }
          for (let index = 0; index < manifest.chunks; index += 1) {
            const request = store.get(`${notebookId}:${index}`);
            request.onsuccess = () => {
              const value = request.result;
              if (value instanceof Uint8Array) values[index] = value;
              else if (value instanceof ArrayBuffer) values[index] = new Uint8Array(value);
              else { reject(new Error(`PDF data chunk ${index + 1} is missing`)); return; }
              remaining -= 1;
              if (remaining === 0) resolve(values);
            };
            request.onerror = () => reject(request.error ?? new Error(`Could not read PDF data chunk ${index + 1}`));
          }
        });
        const result = new Uint8Array(manifest.size);
        let offset = 0;
        for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
        if (offset !== manifest.size) throw new Error("The stored PDF is incomplete.");
        return result;
      }
      return null;
    } finally {
      db.close();
    }
  } catch (error) {
    console.error("Could not load PDF from IndexedDB:", error);
    return null;
  }
}

export function saveCoverImage(notebookId: number, image: Blob): Promise<void> {
  return trackOfflineTask((async () => {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COVER_STORE_NAME, "readwrite");
      tx.objectStore(COVER_STORE_NAME).put(image, String(notebookId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save cover image"));
      tx.onabort = () => reject(tx.error ?? new Error("Saving cover image was aborted"));
    }).finally(() => db.close());
  })());
}

export async function loadCoverImage(notebookId: number): Promise<Blob | null> {
  const db = await openPdfDatabase();
  return new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(COVER_STORE_NAME, "readonly");
    const request = tx.objectStore(COVER_STORE_NAME).get(String(notebookId));
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
    request.onerror = () => reject(request.error ?? new Error("Could not load cover image"));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

export async function deleteCoverImage(notebookId: number): Promise<void> {
  try {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COVER_STORE_NAME, "readwrite");
      tx.objectStore(COVER_STORE_NAME).delete(String(notebookId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not delete cover image"));
    }).finally(() => db.close());
  } catch (error) {
    console.error("Could not delete PDF cover image:", error);
  }
}

export async function deletePdfBytes(notebookId: number): Promise<void> {
  try {
    const db = await openPdfDatabase();
    try {
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).get(String(notebookId));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Could not read PDF metadata before deletion"));
      });
      const chunkCount = stored && typeof stored === "object" && "__goodnotesChunkedPdf" in stored
        ? Math.max(0, Number((stored as PdfChunkManifest).chunks) || 0)
        : 0;
      await runTransaction(db, [STORE_NAME, PDF_CHUNK_STORE, COVER_STORE_NAME], "readwrite", (tx) => {
        tx.objectStore(STORE_NAME).delete(String(notebookId));
        tx.objectStore(COVER_STORE_NAME).delete(String(notebookId));
        for (let index = 0; index < chunkCount; index += 1) {
          tx.objectStore(PDF_CHUNK_STORE).delete(`${notebookId}:${index}`);
        }
      });
    } finally { db.close(); }
  } catch (error) {
    console.error("Could not delete PDF from IndexedDB:", error);
  }
}
