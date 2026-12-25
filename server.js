// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { loadJobs, searchJobs, findJob } from "./lib/jobs.js";
import { createSavedJobsStore } from "./lib/saved-jobs.js";

const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY_BYTES = 1_000_000;

function sendJson(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large");
      error.status = 413;
      throw error;
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("Request body must be valid JSON");
    error.status = 400;
    throw error;
  }
}

export function createApp({ savedJobsPath } = {}) {
  const savedJobs = createSavedJobsStore(savedJobsPath);

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs();
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      if (url.pathname === "/api/saved" && req.method === "GET") {
        const [jobs, savedIds] = await Promise.all([loadJobs(), savedJobs.list()]);
        const savedIdSet = new Set(savedIds);
        return sendJson(res, 200, jobs.filter((job) => savedIdSet.has(job.id)));
      }

      if (url.pathname === "/api/saved" && req.method === "POST") {
        const body = await readJsonBody(req);
        const jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
        if (!jobId) return sendJson(res, 400, { error: "jobId is required" });

        const job = findJob(await loadJobs(), jobId);
        if (!job) return sendJson(res, 404, { error: `Job not found: ${jobId}` });

        const added = await savedJobs.add(jobId);
        return sendJson(res, added ? 201 : 200, { job, saved: true, alreadySaved: !added });
      }

      if (url.pathname.startsWith("/api/saved/") && req.method === "DELETE") {
        let jobId;
        try {
          jobId = decodeURIComponent(url.pathname.slice("/api/saved/".length)).trim();
        } catch {
          return sendJson(res, 400, { error: "Job ID must be URL-encoded correctly" });
        }
        if (!jobId || jobId.includes("/")) {
          return sendJson(res, 400, { error: "A valid job ID is required" });
        }

        const job = findJob(await loadJobs(), jobId);
        if (!job) return sendJson(res, 404, { error: `Job not found: ${jobId}` });
        const removed = await savedJobs.remove(jobId);
        if (!removed) return sendJson(res, 404, { error: `Job is not saved: ${jobId}` });
        return sendJson(res, 200, { removed: true, jobId });
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err.status) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      return sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
