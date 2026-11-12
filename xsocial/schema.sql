-- 在 Supabase 控制台 → SQL Editor 里整段粘贴运行一次即可

-- 用户资料
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) between 2 and 20),
  bio text default '',
  created_at timestamptz default now()
);

-- 帖子
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text default '' check (char_length(content) <= 500),
  media_url text,
  media_type text check (media_type in ('image','video')),
  created_at timestamptz default now()
);
create index if not exists posts_created_idx on public.posts(created_at desc);

-- 点赞
create table if not exists public.likes (
  post_id bigint references public.posts(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (post_id, user_id)
);

-- 评论
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 300),
  created_at timestamptz default now()
);

-- 关注
create table if not exists public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  following_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- 行级安全：所有人可读，只能改自己的
alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.likes    enable row level security;
alter table public.comments enable row level security;
alter table public.follows  enable row level security;

create policy "read profiles"  on public.profiles for select using (true);
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id);

create policy "read posts"   on public.posts for select using (true);
create policy "insert own post" on public.posts for insert with check (auth.uid() = user_id);
create policy "delete own post" on public.posts for delete using (auth.uid() = user_id);

create policy "read likes"   on public.likes for select using (true);
create policy "like as self" on public.likes for insert with check (auth.uid() = user_id);
create policy "unlike own"   on public.likes for delete using (auth.uid() = user_id);

create policy "read comments"   on public.comments for select using (true);
create policy "comment as self" on public.comments for insert with check (auth.uid() = user_id);
create policy "delete own comment" on public.comments for delete using (auth.uid() = user_id);

create policy "read follows"   on public.follows for select using (true);
create policy "follow as self" on public.follows for insert with check (auth.uid() = follower_id);
create policy "unfollow own"   on public.follows for delete using (auth.uid() = follower_id);

-- 图片/视频存储桶（公开读，登录用户只能往自己目录传）
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 52428800)
on conflict (id) do nothing;

create policy "public read media" on storage.objects for select using (bucket_id = 'media');
create policy "upload own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- 自定义头像（2026-11-05 新增）
alter table public.profiles add column if not exists avatar_url text;
