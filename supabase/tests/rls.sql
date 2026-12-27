-- Run in a fresh project SQL Editor as postgres. All test identities and data are rolled back.
begin;
insert into auth.users(id, email, aud, role) values
  ('9a000000-0000-4000-a000-000000000001', 'diq-rollback-a@example.test', 'authenticated', 'authenticated'),
  ('9a000000-0000-4000-a000-000000000002', 'diq-rollback-b@example.test', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"9a000000-0000-4000-a000-000000000001","role":"authenticated"}', true);
insert into public.diq_datasets (name, data, quality) values ('RLS rollback dataset', '[{"date":"2025-01-01","revenue":125}]', '{}');
insert into public.diq_reports (name, markdown) values ('RLS rollback report', '# Evidence');
insert into public.diq_conversations (name, messages) values ('RLS rollback conversation', '[]');
select public.diq_ingest_document('RLS rollback document', jsonb_build_array(
  jsonb_build_object('content', 'Inventory guidance', 'page', 1, 'embedding', to_jsonb(array_fill(1.0::real, array[768])))
));

do $$
begin
  if (select count(*) from public.diq_match_documents(array_fill(1.0::real, array[768])::extensions.vector, .45::real, 4)) <> 1 then
    raise exception 'Owner cannot retrieve the indexed document';
  end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"9a000000-0000-4000-a000-000000000002","role":"authenticated"}', true);
do $$
begin
  if exists(select from public.diq_datasets) or exists(select from public.diq_reports)
     or exists(select from public.diq_conversations) or exists(select from public.diq_documents)
     or exists(select from public.diq_chunks)
     or exists(select from public.diq_match_documents(array_fill(1.0::real, array[768])::extensions.vector, .45::real, 4)) then
    raise exception 'Second user accessed private resources';
  end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"9a000000-0000-4000-a000-000000000001","role":"authenticated"}', true);
delete from public.diq_documents where name = 'RLS rollback document';
do $$
begin
  if exists(select from public.diq_chunks) then
    raise exception 'Document deletion did not remove its chunks';
  end if;
end
$$;

rollback;
select 'RLS isolation, vector retrieval and cascade deletion passed' as result;
