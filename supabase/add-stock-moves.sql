-- add-stock-moves.sql
-- Stock that follows the job (lib/stockFollow.js, lib/stockServer.js): when a job's installation is recorded, the
-- server takes the units on its bill of materials from the catalog's count on hand and writes one row here per
-- product; taking the installation back returns exactly what the row says was taken, and deletes it. The row is
-- also the lock: one per job, product and kind, so nothing is taken twice. Reservations for signed jobs need
-- nothing stored: they are counted live from the quotes.
-- One paste: Supabase > SQL Editor > New query, paste this whole file, Run. Safe to run again.
-- Needs add-products-catalog.sql and add-product-stock.sql (products, products.stock).
-- Each workspace reads its own rows; only the server writes them.

create table if not exists stock_moves (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id) on delete cascade,
  project_id  uuid not null references projects(id) on delete cascade,
  product_id  uuid not null references products(id) on delete cascade,
  kind        text not null default 'install' check (kind in ('install')),
  qty         integer not null check (qty >= 0),
  need        integer not null check (need >= 0),
  created_at  timestamptz not null default now(),
  unique (project_id, product_id, kind)
);
create index if not exists stock_moves_company_idx on stock_moves (company_id, product_id);
alter table stock_moves enable row level security;
drop policy if exists stock_moves_read on stock_moves;
create policy stock_moves_read on stock_moves for select using (company_id = my_company_id());
