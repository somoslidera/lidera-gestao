-- Logo da organização (issue #79, parte 1) · 30/11/2026
-- Arquivos no Storage (bucket "logos"), caminho <org_id>/logo-<timestamp>.png. O app converte toda imagem
-- (PNG, JPG, WEBP, AVIF ou SVG) para um PNG quadrado de 256 px antes de enviar, então o bucket só aceita imagem rasterizada.
-- O banco guarda só a URL pública em dados.conta.logo.
--
-- Bucket PÚBLICO de propósito: a logo aparece no menu, no seletor de unidades e na lista do admin, e é a mesma
-- marca que o restaurante já mostra no Instagram. Ler não exige login; enviar, trocar e apagar seguem a mesma regra
-- da tabela organizacoes (admin, consultor da carteira ou a própria organização), pela função anexo_acesso
-- de anexos-setup.sql (precisa ter rodado antes).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists logos_sel on storage.objects;
drop policy if exists logos_ins on storage.objects;
drop policy if exists logos_upd on storage.objects;
drop policy if exists logos_del on storage.objects;
-- o select (com login) é o que o upload/remove do supabase-js usa para achar o objeto; a leitura pública vem do bucket público
create policy logos_sel on storage.objects for select to authenticated using (bucket_id = 'logos' and public.anexo_acesso(name));
create policy logos_ins on storage.objects for insert to authenticated with check (bucket_id = 'logos' and public.anexo_acesso(name));
create policy logos_upd on storage.objects for update to authenticated using (bucket_id = 'logos' and public.anexo_acesso(name)) with check (bucket_id = 'logos' and public.anexo_acesso(name));
create policy logos_del on storage.objects for delete to authenticated using (bucket_id = 'logos' and public.anexo_acesso(name));

select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'logos';
