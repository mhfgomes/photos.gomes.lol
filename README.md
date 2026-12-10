# photos.gomes.lol

Galeria pessoal em Astro (SSR), com componentes React, shadcn/ui e Tailwind CSS, e um painel de gestão em `/admin`. O Worker lê as fichas e as categorias do Cloudflare D1 e serve as fotografias de um bucket R2 privado.

## Desenvolvimento local

Requer Node.js 24.

```sh
npm ci
npm run db:local
npm run dev
```

Abre `http://localhost:4321` para ver a galeria e `http://localhost:4321/admin` para gerir o conteúdo. O modo de desenvolvimento permite o acesso ao painel através de loopback. A pré-visualização do build usa a proteção de produção.

```sh
npm run check
npm run build
```

## Publicação na Cloudflare

1. Confirma que a zona `gomes.lol` está na tua conta Cloudflare. O Worker irá usar o domínio personalizado `photos.gomes.lol`, definido em `wrangler.jsonc`.
2. Cria o D1 e o R2 na mesma conta. Mantém o bucket privado. Se já existirem recursos dedicados a esta galeria, usa esses recursos.
   ```sh
   npx wrangler login
   npx wrangler d1 create photos-gomes-lol
   npx wrangler r2 bucket create photos-gomes-lol
   ```
3. Copia `wrangler.jsonc` para `wrangler.production.jsonc` e preenche `d1_databases[0].database_id` com o UUID da base de dados. Este ficheiro fica fora do Git e o estado local continua a usar a configuração original.
4. No Cloudflare Zero Trust, cria uma aplicação Access do tipo **Self-hosted** para `photos.gomes.lol/admin` e `photos.gomes.lol/admin/*`. Na política **Allow**, inclui apenas o teu endereço de email. Podes usar o código de acesso por email como método de login. Preenche as variáveis em `wrangler.production.jsonc` com o domínio da equipa, por exemplo `a-tua-equipa.cloudflareaccess.com`, em `ACCESS_TEAM_DOMAIN` e o **Application Audience (AUD) Tag** em `ACCESS_AUD`.
5. Aplica a migração e publica.
   ```sh
   npx wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc
   PHOTOS_WRANGLER_CONFIG=wrangler.production.jsonc npm run deploy
   ```
6. Abre o domínio e confirma que a galeria é pública e o painel pede autenticação.

## O painel

O painel tem duas áreas: **Fotografias** (`/admin`, com filtros por estado, categoria e título guardados no endereço; `/admin/nova` para adicionar; `/admin/<id>` para editar) e **Categorias** (`/admin/categorias`, para criar, mudar o nome e remover). O tema claro ou escuro segue o sistema até escolheres outro no seletor do cabeçalho; a escolha fica guardada no browser.

## Adicionar uma fotografia

Em **Fotografias**, escolhe **Adicionar fotografia** e carrega um JPEG, PNG, WebP ou AVIF até 45 MB. O browser sugere os campos que encontra no EXIF e gera dois WebP com até 800 e 2200 píxeis no lado maior. O Worker guarda as duas versões WebP e o ficheiro original no R2 privado. Na ficha da fotografia no painel, escolhe **Descarregar original** para obter o ficheiro tal como foi carregado, com o EXIF original.

Escolhe **Publicada** para mostrar a fotografia na galeria, ou **Rascunho** para a manter apenas no painel. Mudar uma fotografia para rascunho também retira os ficheiros do acesso público. Apagar definitivamente remove o original e as duas versões do R2, bem como a ficha do D1. Para remover uma categoria que ainda tem fotografias, move-as primeiro para outra categoria.
