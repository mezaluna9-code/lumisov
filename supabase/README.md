# Lumisov Platform — Supabase

This directory contains the database migrations for Lumisov's teacher-access MVP.

## Current scope

- Teacher profiles linked to Supabase Auth users.
- Public metadata for published learning resources and preview-page references.
- Per-teacher download event records.
- A private `vocational-workbooks` Storage bucket for master PDFs.

## Security model

- Row Level Security is enabled on all public tables.
- Teachers can read and update only their own profile.
- Published resource metadata can be read publicly; unpublished resources remain hidden.
- Teachers can insert and read only their own download events.
- The workbook bucket is private. No browser-facing storage read policy is created.

## Planned download flow

1. Teacher signs in through Supabase Auth.
2. The app requests a download for a published resource.
3. A trusted server-side function verifies the session and resource access.
4. The function creates a personalized watermarked PDF, records the download event, and returns the generated file.
5. The original PDF remains private and is never exposed through a public URL.

The server-side watermark/download function is intentionally not included yet. Do not place the Supabase service-role key in GitHub Pages or browser JavaScript.

## Apply migrations

The GitHub integration can deploy migrations from this folder when production deployment is enabled. Check the Supabase project's migration/deployment status after the integration has finished. If automatic migration deployment is not enabled for this project, apply the SQL migration from the Supabase SQL Editor.

