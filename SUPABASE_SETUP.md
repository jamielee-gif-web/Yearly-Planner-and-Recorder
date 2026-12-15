# Supabase 同步設定教學

跟住做大約 10 分鐘。完成之後，手機同 iPad 登入同一個帳戶，planner 資料就會自動同步。
唔做呢一步都冇問題，app 照樣喺單一裝置用到。

## 1. 開 Supabase 項目

1. 去 https://supabase.com ，㩒 **Start your project**。
2. 揀 **Continue with Google**，用你嘅 Google 帳戶登入（唔使另外記多個密碼）。
3. 㩒 **New project**：
   - Name 隨意，例如 `2027-planner`
   - Database Password 隨意設定一個（呢個密碼之後唔使再用，但要填）
   - Region 揀近香港嘅，例如 **Southeast Asia (Singapore)**
4. 㩒 **Create new project**，等一兩分鐘俾佢起好。

## 2. 建立資料表（貼一段 SQL 就得）

1. 喺左邊 menu 㩒 **SQL Editor**。
2. 㩒 **New query**，將下面成段貼入去，再㩒 **Run**：

```sql
create table if not exists public.planner_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.planner_state enable row level security;

create policy "自己睇返自己嘅資料"
  on public.planner_state for select
  using (auth.uid() = user_id);

create policy "自己新增自己嘅資料"
  on public.planner_state for insert
  with check (auth.uid() = user_id);

create policy "自己更新自己嘅資料"
  on public.planner_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

見到「Success」就得。呢段 SQL 會開一張表存你嘅 planner 資料，
同埋開 RLS（Row Level Security）：每個人只可以睇同改自己嗰一行資料，
冇登入嘅人乜都睇唔到。

## 3. 開啟電郵登入

1. 左邊 menu 㩒 **Authentication**。
2. 㩒 **Sign In / Providers**（或者 **Providers**），確認 **Email** 係開啟狀態（預設通常已經開咗）。
3. 㩒 **URL Configuration**：
   - **Site URL** 填你個 app 嘅網址，例如 `https://<你嘅GitHub用戶名>.github.io/2027-planner/`
   - **Redirect URLs** 㩒 **Add URL**，同樣填上面嗰個網址，再㩒 **Save**。

呢一步好重要：唔填嘅話，電郵登入連結㩒完唔會跳返去你個 app。

## 4. 複製兩個值去 app 設定頁

1. 左邊 menu 㩒 **Project Settings**（齒輪 icon）→ **API**。
2. 你會見到兩個值，逐個複製：
   - **Project URL**：好似 `https://xxxxxxxx.supabase.co`
   - **anon public** key：好長一串，以 `eyJ` 開頭（喺「Project API keys」入面，唔好拎 `service_role` 嗰條）
3. 打開你個 planner app，去**設定**頁：
   - 將 Project URL 貼入「Supabase Project URL」
   - 將 anon public key 貼入「anon public key」
   - 㩒**儲存同步設定**

> **anon key 安全嗎？** 安全。anon public key 本來就係設計俾前端 app 用嘅，
> 貼喺自己個 app 度冇問題。真正保護你資料嘅係上面第 2 步嘅 RLS 規則：
> 冇登入、或者登入咗但唔係你本人，都讀唔到你嗰行資料。
> 唯一唔可以俾人嘅係 `service_role` key，呢個 app 唔需要佢，唔好貼入嚟。

## 5. 登入（每部裝置做一次）

喺 app 設定頁下面揀其中一種：

- **電郵連結（推薦，唔使記密碼）：** 填你嘅電郵，㩒**寄登入連結俾我**，
  去電郵㩒條連結，就會跳返 app 自動登入。
- **密碼登入：** 第一次先㩒**註冊新帳戶**（填電郵＋密碼），去電郵確認帳戶之後，
  再用**用密碼登入**。

手機同 iPad 用**同一個電郵**登入，資料就會同步。右上角會顯示「已同步」。

## 常見問題

- **㩒咗電郵連結但跳唔返 app？** 檢查第 3 步嘅 Site URL 同 Redirect URLs
  有冇填啱你個 app 網址（記得最後要有 `/2027-planner/` 嗰部分）。
- **顯示「同步失敗」？** 通常係 Project URL 或者 anon key 貼錯咗，
  或者第 2 步嘅 SQL 未成功執行。對返一次再㩒「即刻同步」。
- **換咗新電話？** 喺新機開 app，去設定頁貼返同一個 Project URL 同 anon key，
  用同一個電郵登入，資料就會拉返落嚟。
- **唔想同步啦？** 喺設定頁㩒**登出同步**就得，本地資料會保留。
