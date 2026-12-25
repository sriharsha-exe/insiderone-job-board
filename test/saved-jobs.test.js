import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

async function startTestServer(t, savedJobsPath) {
  const server = createApp({ savedJobsPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

async function temporaryStore(t) {
  const directory = await mkdtemp(join(tmpdir(), "job-board-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "saved-jobs.json");
}

test("saved jobs API supports listing, saving, duplicate prevention and removal", async (t) => {
  const savedJobsPath = await temporaryStore(t);
  const baseUrl = await startTestServer(t, savedJobsPath);

  let response = await fetch(`${baseUrl}/api/saved`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);

  response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j1" }),
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).job.id, "j1");

  response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j1" }),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).alreadySaved, true);

  response = await fetch(`${baseUrl}/api/saved`);
  assert.deepEqual((await response.json()).map((job) => job.id), ["j1"]);

  response = await fetch(`${baseUrl}/api/saved/j1`, { method: "DELETE" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { removed: true, jobId: "j1" });

  response = await fetch(`${baseUrl}/api/saved`);
  assert.deepEqual(await response.json(), []);
});

test("saved jobs persist in the JSON file and can be read by a new app instance", async (t) => {
  const savedJobsPath = await temporaryStore(t);
  const firstBaseUrl = await startTestServer(t, savedJobsPath);

  const response = await fetch(`${firstBaseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j4" }),
  });
  assert.equal(response.status, 201);
  assert.deepEqual(JSON.parse(await readFile(savedJobsPath, "utf8")), ["j4"]);

  // A new server instance uses the same file, just as it would after a restart.
  const secondBaseUrl = await startTestServer(t, savedJobsPath);
  const savedResponse = await fetch(`${secondBaseUrl}/api/saved`);
  assert.deepEqual((await savedResponse.json()).map((job) => job.id), ["j4"]);
});

test("saved jobs API returns clear errors for invalid requests and unknown jobs", async (t) => {
  const baseUrl = await startTestServer(t, await temporaryStore(t));

  let response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{not json",
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /valid JSON/);

  response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /jobId is required/);

  response = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "unknown" }),
  });
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /Job not found/);

  response = await fetch(`${baseUrl}/api/saved/j1`, { method: "DELETE" });
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /not saved/);
});

test("simultaneous saves do not create duplicate IDs", async (t) => {
  const savedJobsPath = await temporaryStore(t);
  const baseUrl = await startTestServer(t, savedJobsPath);
  const requests = Array.from({ length: 5 }, () => fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j2" }),
  }));
  const responses = await Promise.all(requests);
  assert.ok(responses.every((response) => [200, 201].includes(response.status)));
  assert.deepEqual(JSON.parse(await readFile(savedJobsPath, "utf8")), ["j2"]);
});
