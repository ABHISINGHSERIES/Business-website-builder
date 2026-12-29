# BizLaunch Studio

A responsive website builder for local businesses. Edit business details, generate copy with AI, preview a website live, save projects to a Supabase account, export standalone HTML, and publish customer sites through Netlify.

## Stack
- Node.js 20+ and Express
- Supabase Auth + Postgres with Row Level Security
- OpenAI API (server-side key only)
- Netlify deploy API for exported customer websites
- Render for application hosting

## Local run
1. Install Node.js 20+.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set the environment values.
4. Run `npm start`, then open `http://localhost:3000`.

## Required environment
- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_ANON_KEY`: Supabase anon or publishable key.
- `OPENAI_API_KEY`: required to enable AI content generation.
- `NETLIFY_AUTH_TOKEN`: required to publish customer websites.
- `OPENAI_MODEL`: optional; defaults to `gpt-4.1-mini`.
- `NETLIFY_SITE_ID`: optional; pin publishes to an existing Netlify site.

Never commit real secrets or expose the OpenAI/Netlify keys in browser code.

## Database
The `supabase/schema.sql` file creates the projects table and owner-only RLS policies. The connected Supabase project has this table and its four RLS policies applied.

## Hosting
The app is a Node web service, not a GitHub Pages static site. It is configured for Render with `npm install`, `npm start`, and health check `/health`.

## MVP limitations before public launch
Add abuse controls and per-user AI/publishing quotas, CAPTCHA, billing if needed, operational monitoring, backup/retention policy, and an independent security review before commercial public use. AI generation and Netlify publishing remain disabled until their respective server secrets are configured.
