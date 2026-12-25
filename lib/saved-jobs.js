// File-backed saved-job storage. Mutations are queued so concurrent requests
// cannot overwrite each other's updates.
import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

async function readIds(path) {
  try {
    const raw = await readFile(path, "utf8");
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
      throw new Error("Saved-jobs file must contain an array of job IDs");
    }
    return [...new Set(ids)];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function writeIds(path, ids) {
  const filePath = path instanceof URL ? fileURLToPath(path) : path;
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(ids, null, 2)}\n`, "utf8");
  await rename(temporaryPath, filePath);
}

/** Create an isolated JSON-file store for saved job IDs. */
export function createSavedJobsStore(path = new URL("../saved-jobs.json", import.meta.url)) {
  let pending = Promise.resolve();

  function enqueue(operation) {
    const result = pending.then(operation, operation);
    // Keep the queue usable after a failed operation; return the original
    // promise so the request still receives the error.
    pending = result.catch(() => {});
    return result;
  }

  return {
    async list() {
      await pending;
      return readIds(path);
    },

    add(jobId) {
      return enqueue(async () => {
        const ids = await readIds(path);
        if (ids.includes(jobId)) return false;
        await writeIds(path, [...ids, jobId]);
        return true;
      });
    },

    remove(jobId) {
      return enqueue(async () => {
        const ids = await readIds(path);
        if (!ids.includes(jobId)) return false;
        await writeIds(path, ids.filter((id) => id !== jobId));
        return true;
      });
    },
  };
}
