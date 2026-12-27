begin;
create extension if not exists vector with schema extensions;

create table public.diq_datasets (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
    name text not null check (char_length(name) between 1 and 120),
    data jsonb not null check (jsonb_typeof(data) = 'array' and jsonb_array_length(data) between 1 and 10000),
    quality jsonb not null,
    created_at timestamptz not null default now()
);

create table public.diq_documents (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
    name text not null check (char_length(name) between 1 and 120),
    chunk_count integer not null check (chunk_count between 1 and 140),
    created_at timestamptz not null default now(),
    unique (id, owner)
);

create table public.diq_chunks (
    id bigint generated always as identity primary key,
    document_id uuid not null,
    owner uuid not null default auth.uid(),
    content text not null check (char_length(content) between 1 and 1200),
    page integer,
    "position" integer not null,
    embedding extensions.vector(768) not null,
    foreign key (document_id, owner) references public.diq_documents(id, owner) on delete cascade,
    unique (document_id, "position")
);

create table public.diq_conversations (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
    name text not null check (char_length(name) between 1 and 160),
    messages jsonb not null check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) <= 40),
    created_at timestamptz not null default now()
);

create table public.diq_reports (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
    name text not null check (char_length(name) between 1 and 160),
    markdown text not null check (char_length(markdown) between 1 and 30000),
    created_at timestamptz not null default now()
);

do $$
declare entity text;
begin
    foreach entity in array array['diq_datasets','diq_documents','diq_chunks','diq_conversations','diq_reports']
    loop
        execute format('alter table public.%I enable row level security', entity);
        execute format('revoke all on table public.%I from anon, public, authenticated', entity);
        execute format('grant select, insert, delete on table public.%I to authenticated', entity);
        execute format('create policy owner_read on public.%I for select to authenticated using ((select auth.uid()) = owner)', entity);
        execute format('create policy owner_insert on public.%I for insert to authenticated with check ((select auth.uid()) = owner)', entity);
        execute format('create policy owner_delete on public.%I for delete to authenticated using ((select auth.uid()) = owner)', entity);
        execute format('create index on public.%I (owner)', entity);
    end loop;
end
$$;

grant update (name, messages) on public.diq_conversations to authenticated;
create policy owner_update on public.diq_conversations for update to authenticated
using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);

create function public.diq_ingest_document(document_name text, parts jsonb)
returns jsonb language plpgsql security invoker set search_path = public, extensions
as $$
declare document public.diq_documents%rowtype;
begin
    insert into public.diq_documents (name, chunk_count)
    values (document_name, jsonb_array_length(parts)) returning * into document;
    insert into public.diq_chunks (document_id, content, page, "position", embedding)
    select document.id, item->>'content', (item->>'page')::integer, ordinality::integer,
           (item->'embedding')::text::extensions.vector
    from jsonb_array_elements(parts) with ordinality as entries(item, ordinality);
    return to_jsonb(document);
end;
$$;

create function public.diq_match_documents(query_embedding extensions.vector(768),
    minimum_similarity real, match_limit integer)
returns table(name text, content text, page integer, "position" integer, similarity double precision)
language sql stable security invoker set search_path = public, extensions
as $$
    select d.name, c.content, c.page, c."position", 1 - (c.embedding <=> query_embedding)
    from public.diq_chunks c join public.diq_documents d on d.id = c.document_id
    where 1 - (c.embedding <=> query_embedding) >= greatest(0, least(1, minimum_similarity))
    order by c.embedding <=> query_embedding
    limit greatest(1, least(10, match_limit));
$$;

revoke execute on function public.diq_ingest_document(text,jsonb) from public, anon;
revoke execute on function public.diq_match_documents(extensions.vector,real,integer) from public, anon;
grant execute on function public.diq_ingest_document(text,jsonb) to authenticated;
grant execute on function public.diq_match_documents(extensions.vector,real,integer) to authenticated;
commit;
