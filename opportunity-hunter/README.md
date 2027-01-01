# Abhi Opportunity Hunter

A private job and freelance client pipeline for Abhi Singh.

## Features
- Track job opportunities and potential freelance clients.
- Store source links and publicly supplied contact details.
- Track stages and follow-up dates.
- Generate editable outreach drafts and open Gmail compose.
- Search shortcuts for jobs and client prospects.
- Export a JSON backup.

## Run locally
```bash
npm start
```
Open http://localhost:10000.

Set `APP_PASSWORD` before running. Example:
```bash
APP_PASSWORD="replace-with-a-long-private-password" npm start
```

## Deployment notes
Deploy this folder as a Node web service. Set `APP_PASSWORD` as a private environment variable. The current starter stores data in a local JSON file; on hosts with ephemeral filesystems, data may be lost on redeploy/restart. Configure persistent storage or a managed database before relying on it for important records. Do not enter sensitive identity documents or passwords.

## Safety
The app does not automatically send emails, WhatsApp messages or job applications. It creates drafts and opens compose screens so the user can review and send. Verify every listing and contact, and never pay a recruiter for a job.
