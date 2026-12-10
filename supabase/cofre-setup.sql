-- Cofre de envio de acessos · 08/12/2026
-- Página pública /enviar/ (link com token, sem login) para o cliente mandar à Lidera chave de API, acesso a banco
-- de dados ou certificado digital, em vez de mandar pelo WhatsApp. Edge Function: supabase/functions/cofre.
--
-- Regras:
--   * Só a Edge Function (service role) lê e grava. RLS ligado e SEM políticas: nenhum login acessa pelo app.
--   * O valor secreto fica cifrado (AES-GCM, chave COFRE_CHAVE nos secrets da função). O banco nunca vê o texto.
--   * Nenhuma ação devolve o segredo para a tela: o admin só vê o resumo e manda o segredo, do servidor,
--     para o cofre da Lidera (Infisical). Depois, "Concluir" apaga o cifrado e os arquivos.

create table if not exists public.cofre_links (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizacoes(id) on delete cascade,
  token_hash   text not null unique,              -- sha256 do token; o token só existe no link
  rotulo       text not null default '',          -- ex.: "PDV Legal", "Certificado NF-e"
  criado_por   uuid,
  criado_em    timestamptz not null default now(),
  expira_em    timestamptz not null,
  revogado     boolean not null default false,
  usos         int not null default 0,
  max_usos     int not null default 20,
  ultimo_envio timestamptz
);

create table if not exists public.cofre_envios (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizacoes(id) on delete cascade,
  link_id        uuid references public.cofre_links(id) on delete set null,
  tipo           text not null,                   -- api | banco | certificado | outro
  sistema        text not null default '',
  resumo         jsonb not null default '{}',     -- só o que não é segredo (campos não secretos, validade do certificado)
  cifrado        text,                            -- base64(iv || AES-GCM(JSON dos valores secretos)); null depois de concluir
  anexos         jsonb not null default '[]',     -- [{nome, mime, tamanho, secreto, path}]; arquivos cifrados no bucket "cofre"
  status         text not null default 'recebido',-- recebido | no_cofre | concluido
  criado_em      timestamptz not null default now(),
  infisical_em   timestamptz,
  infisical_por  uuid,
  infisical_nomes jsonb,                          -- nomes (nunca valores) gravados no cofre
  concluido_em   timestamptz,
  concluido_por  uuid
);

create index if not exists cofre_envios_status_idx on public.cofre_envios (status, criado_em desc);
create index if not exists cofre_links_org_idx on public.cofre_links (org_id, criado_em desc);

alter table public.cofre_links  enable row level security;
alter table public.cofre_envios enable row level security;
revoke all on public.cofre_links, public.cofre_envios from anon, authenticated;

-- Arquivos cifrados. Bucket privado e sem políticas: só a service role lê e grava.
insert into storage.buckets (id, name, public, file_size_limit)
values ('cofre', 'cofre', false, 8388608)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- conferência
select relname, relrowsecurity from pg_class where relname in ('cofre_links','cofre_envios');
select id, public, file_size_limit from storage.buckets where id = 'cofre';
