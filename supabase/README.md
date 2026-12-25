# Lumisov Platform — Supabase

This directory contains the database migrations for Lumisov's teacher-access MVP.

## Current scope

- Teacher profiles linked to Supabase Auth users.
- Public metadata for published learning resources and preview-page references.
- Per-teacher resource view and download-request event records.
- A private `vocational-workbooks` Storage bucket for master PDFs.

## Security model

- Row Level Security is enabled on all public tables.
- Teachers can read and update only their own profile.
- Published resource metadata can be read publicly; unpublished resources remain hidden.
- Teachers can insert and read only their own download events.
- The workbook bucket is private. Authenticated teachers can read objects in that bucket only through short-lived signed URLs.

## Planned download flow

1. Teacher signs in through Supabase Auth.
2. The app requests a download for a published resource.
3. The browser verifies the signed-in session and requests a 60-second signed URL from the private bucket.
4. The app records a `view` event and a `download_requested` event in `resource_access_events`.
5. The original PDF remains private; the temporary signed URL expires after 60 seconds.

Note: `download_requested` records a successful signed-URL request, not proof that the file finished saving on the teacher's device. This MVP does not yet watermark PDFs. Never place the Supabase service-role key in GitHub Pages or browser JavaScript.

## Apply migrations

The GitHub integration can deploy migrations from this folder when production deployment is enabled. Check the Supabase project's migration/deployment status after the integration has finished. If automatic migration deployment is not enabled for this project, apply the SQL migration from the Supabase SQL Editor.

