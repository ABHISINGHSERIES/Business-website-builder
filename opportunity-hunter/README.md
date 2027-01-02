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


## Current integrations and setup

The dashboard now includes public job-board research, an AI assistant endpoint, a manual customer-support ticket inbox and an integration-health panel.

Set these values in Render → abhi-opportunity-hunter → Environment (never commit real secrets):
- `APP_PASSWORD`: required private workspace password.
- `GEMINI_API_KEY`: enables the AI assistant.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: reserved for server-side database persistence; keep the service-role key server-only.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`: required before a standalone website can access Gmail. The ChatGPT Gmail connection does not automatically transfer to this website.
- `SUPPORT_WEBHOOK_SECRET`: optional shared secret for a future external support-channel webhook.

The customer ticket form currently accepts manually pasted enquiries. It is not connected to WhatsApp, a live website chat or a business inbox. The local JSON store on Render may be lost on restart/redeploy; do not rely on it as permanent storage until the Supabase server credentials are configured and persistence code is enabled.

The AI assistant and external actions must be reviewed by a human. This app does not auto-submit job applications or send customer emails.
