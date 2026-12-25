const jobsList = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const search = document.getElementById("search");
const jobsCount = document.getElementById("jobs-count");
const savedCount = document.getElementById("saved-count");
const jobsEmpty = document.getElementById("jobs-empty");
const savedEmpty = document.getElementById("saved-empty");
const status = document.getElementById("status");

let savedIds = new Set();

function setStatus(message = "", isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data;
}

function makeJobItem(job, { saved = false } = {}) {
  const item = document.createElement("li");
  const info = document.createElement("div");
  info.className = "job-info";

  const title = document.createElement("p");
  title.className = "job-title";
  title.textContent = job.title;
  const meta = document.createElement("p");
  meta.className = "job-meta";
  meta.textContent = `${job.company} · ${job.location}`;
  const stipend = document.createElement("p");
  stipend.className = "job-stipend";
  stipend.textContent = `₹${Number(job.stipend).toLocaleString("en-IN")} / month`;
  info.append(title, meta, stipend);

  const button = document.createElement("button");
  if (saved) {
    button.className = "remove";
    button.type = "button";
    button.textContent = "Remove";
    button.addEventListener("click", () => removeJob(job.id));
  } else {
    button.type = "button";
    button.textContent = savedIds.has(job.id) ? "Saved" : "Save job";
    button.disabled = savedIds.has(job.id);
    button.setAttribute("aria-label", `${button.textContent}: ${job.title}`);
    button.addEventListener("click", () => saveJob(job.id));
  }

  item.append(info, button);
  return item;
}

async function showJobs(query = "") {
  try {
    const jobs = await api(`/api/jobs?q=${encodeURIComponent(query)}`);
    jobsList.replaceChildren(...jobs.map((job) => makeJobItem(job)));
    jobsCount.textContent = `${jobs.length} ${jobs.length === 1 ? "role" : "roles"}`;
    jobsEmpty.hidden = jobs.length !== 0;
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function showSavedJobs() {
  try {
    const jobs = await api("/api/saved");
    savedIds = new Set(jobs.map((job) => job.id));
    savedList.replaceChildren(...jobs.map((job) => makeJobItem(job, { saved: true })));
    savedCount.textContent = `${jobs.length} saved`;
    savedEmpty.hidden = jobs.length !== 0;
    await showJobs(search.value);
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function saveJob(jobId) {
  try {
    const result = await api("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    setStatus(result.alreadySaved ? "This job is already in your saved list." : "Job saved.");
    await showSavedJobs();
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function removeJob(jobId) {
  try {
    await api(`/api/saved/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    setStatus("Job removed from your saved list.");
    await showSavedJobs();
  } catch (error) {
    setStatus(error.message, true);
  }
}

search.addEventListener("input", () => showJobs(search.value));

await Promise.all([showJobs(), showSavedJobs()]);
