create table if not exists public.messages (
  id bigserial primary key,
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists messages_pair_idx on public.messages (sender_id, receiver_id, created_at);
create index if not exists messages_recv_idx on public.messages (receiver_id, read);
alter table public.messages enable row level security;
drop policy if exists dm_select on public.messages;
create policy dm_select on public.messages for select using (auth.uid() = sender_id or auth.uid() = receiver_id);
drop policy if exists dm_insert on public.messages;
create policy dm_insert on public.messages for insert with check (auth.uid() = sender_id and sender_id <> receiver_id);
drop policy if exists dm_update on public.messages;
create policy dm_update on public.messages for update using (auth.uid() = receiver_id) with check (auth.uid() = receiver_id);
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
