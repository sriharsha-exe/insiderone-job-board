# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```sh
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server and JSON API.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `lib/saved-jobs.js`: file-backed saved-job storage.
- `jobs.json`: the jobs.
- `saved-jobs.json`: created automatically when the first job is saved.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Saved jobs feature

The page lets students save a job, see all saved jobs in a separate section, and
remove a saved job. Saved job IDs are stored in `saved-jobs.json` on the server,
so they remain saved after a page reload or server restart. No database or
third-party packages are used.

The API endpoints are:

- `GET /api/saved` — returns the saved job records.
- `POST /api/saved` — accepts `{ "jobId": "j1" }` and saves that job.
- `DELETE /api/saved/:jobId` — removes a saved job.

Saving an already-saved job does not create a duplicate. Missing IDs, unknown
jobs, malformed JSON, and attempts to remove a job that is not saved return
clear HTTP errors.

## Existing jobs API

- `GET /api/jobs?q=` lists jobs, optionally filtered by title, company or location.
- `GET /` serves the page.

## Implementation decisions

The saved file stores job IDs rather than copies of whole job records. The API
looks up the current job details in `jobs.json`, which avoids duplicate or stale
job data. Writes are queued and written through a temporary file before rename,
so simultaneous saves do not overwrite one another and a partial write is less
likely to corrupt the saved list. I kept the project dependency-free and used
Node's built-in test runner, as requested by the starter.

## What I would do next

For a real multi-user deployment, I would add authentication and scope saved
jobs to each user, then move persistence to a database. I would also add
end-to-end browser tests and operational logging. Those are intentionally out
of scope for this small single-user work sample.
