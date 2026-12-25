-- Allow anyone to view only the four-page ATP preview PDF.
-- The full workbook remains readable only by authenticated teachers.
drop policy if exists "Public can read ATP workbook preview" on storage.objects;
create policy "Public can read ATP workbook preview"
  on storage.objects for select to anon
  using (
    bucket_id = 'vocational-workbooks'
    and name = 'atp/solving-simple-workplace-problems-preview.pdf'
  );
