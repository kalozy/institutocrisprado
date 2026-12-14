# Instituto Cris Prado: site + cursos + painel de leads

Site completo para **institutocrisprado.com.br**, pronto para GitHub + Vercel.

| Endereço | Página |
|---|---|
| `/` | Instituto Cris Prado (página principal) |
| `/start-lips/` | Start Lips |
| `/start-rino/` (atalho `/startrino`) | Start Rino: VSL, formulário e checkout da Hubla |
| `/transforme-faces-com-fios/` | Transforme Faces com Fios |
| `/desafio-faces-com-fios/` (atalho `/desafio`) | Desafio Transforme Faces com Fios: evento de 12/jan, R$ 47, checkout Hubla |
| `/admin/` | Painel de leads e configurações (todas as páginas) |

Todas as páginas usam a mesma paleta do Instituto (creme, marrom e dourado). Todas têm Meta Pixel + API de Conversões.

## Estrutura

```
public/                         tudo que vai para o navegador
  index.html                    Instituto (imagens e fontes extraídas para assets/)
  assets/cp-track.js            rastreamento Meta compartilhado (Pixel + CAPI)
  assets/cp-course.js           formulário, oferta, vídeo e checkout dos cursos
  start-lips/                   página + fotos/vídeo do curso
  transforme-faces-com-fios/    página + fotos/vídeo do curso
  desafio-faces-com-fios/       página de venda do evento (mesmo formulário e checkout dos cursos)
  start-rino/                   página + vídeo do Start Rino
  admin/                        painel
api/                            funções do Vercel (Node)
  settings.js  lead.js  event.js  webhook.js  admin.js
lib/                            código compartilhado das funções (banco, Meta, login)
scripts/dev-server.mjs          servidor para testar no computador
vercel.json                     configuração do Vercel (pasta public, redirecionamentos, cache)
```

## Publicar

### 1. GitHub
Crie um repositório e suba o conteúdo desta pasta (o `.gitignore` já deixa `node_modules` e `.env` de fora).

### 2. Vercel
1. **Add New > Project**, importe o repositório. Não precisa mudar nada: o `vercel.json` já define a pasta `public` e as funções em `api/`.
2. **Storage > Create Database > Neon (Postgres)** e conecte ao projeto. O Vercel cria a variável `DATABASE_URL` sozinho. As tabelas são criadas no primeiro acesso.
3. **Settings > Environment Variables**, adicione:
   - `ADMIN_PASSWORD`: senha do painel
   - `APP_SECRET`: texto aleatório com 32 caracteres ou mais (no terminal: `openssl rand -hex 32`). Ele assina o login e a chave do webhook; se trocar, o login cai e a URL do webhook muda.
4. Faça um novo deploy (**Deployments > Redeploy**) para as variáveis valerem.

### 3. Domínio
**Settings > Domains**, adicione `institutocrisprado.com.br` e `www.institutocrisprado.com.br` e crie no DNS os registros que o Vercel mostrar. Deixe o `www` redirecionando para o domínio sem www (as páginas usam esse como endereço oficial).

### 4. Painel (`/admin/`)
Em **Configurações**:
- **Meta Ads** (vale para o site todo): ID do Pixel, token da API de Conversões, código de teste → **Testar conexão com a Meta** → apague o código de teste.
- **Cada curso**: link do checkout, preço, preço riscado e parcelamento (opcionais), faixa da campanha, fim da condição (contagem regressiva real), mensagem do WhatsApp e, se quiser, um Pixel próprio.
- **Webhook**: copie a URL de cada curso e cadastre no checkout (evento de pagamento aprovado).

Links antigos `/cursos`, `/sobre`, `/procedimentos` e `/contato` redirecionam para as seções da página principal.

## Rastreamento Meta

Cada evento sai do navegador (Pixel) e do servidor (CAPI) com o mesmo `event_id`, e a Meta remove as duplicatas. A CAPI recebe IP, navegador, `fbp`, `fbc`, `external_id` e, depois do formulário, e-mail, telefone e nome com hash SHA-256. A origem da campanha (UTMs e `fbclid`) vale para o site todo: quem chega por um anúncio da página principal e vai para um curso leva a campanha até o checkout.

| Evento | Página | Quando |
|---|---|---|
| PageView | todas | Ao abrir |
| ViewContent | cursos | Ao abrir (com valor) |
| Scroll25 / 50 / 75 / 90 | todas | Rolagem |
| TimeOnPage30 / 60 / 120 | todas | Tempo com a aba visível |
| **Contact** | principal | Clique no WhatsApp, telefone ou e-mail (`channel`, `position`) |
| ClickCourse | principal | Clique em um curso |
| ClickInstagram | principal | Clique no Instagram |
| ViewOffer | cursos | Oferta aparece na tela |
| ClickCTA | cursos | Clique em qualquer botão (`position`) |
| VideoSoundOn / Video50 / VideoComplete | cursos | Vídeo com som |
| FAQOpen | cursos | Pergunta aberta |
| FormStart | cursos | Primeiro campo do formulário |
| **Lead** | cursos | Primeiro envio completo do formulário |
| **InitiateCheckout** | cursos | Ida para o checkout |
| Purchase | cursos | Webhook de pagamento (opcional; desligado por padrão) |

Para campanhas da página principal, otimize por **Contact**. A página do desafio funciona como um curso (formulário → checkout da Hubla); preço e link ficam no painel.

O tipo `group` (página que só leva a um grupo de WhatsApp, com Lead no clique) continua disponível em `lib/products.js` para páginas futuras.

## Testar no computador

```bash
npm install
DATABASE_URL="postgres://..." ADMIN_PASSWORD="teste" APP_SECRET="um-texto-aleatorio-bem-longo" npm run dev
# abre em http://localhost:3000
```
Pode usar a mesma `DATABASE_URL` do Neon (copie em Storage no Vercel).

## Novo curso

1. Copie a pasta de um curso em `public/` com o novo nome e troque textos, fotos e vídeo (os caminhos usam `/nome-da-pasta/assets/...`).
2. No fim do `index.html` do curso, troque `product`, `productName` e `category` em `window.CP_PAGE`.
3. Em `lib/products.js`, adicione o curso com o mesmo `id`.
4. Adicione um link para ele em `public/index.html` (seção de cursos e rodapé).

## Antes de publicar

- **Transforme Faces com Fios**: o vídeo não diz formato, carga horária, prazo de acesso, certificado nem bônus, e a página não promete nada disso. O preço vem do painel.
- **Start Lips**: confirmar prazo de acesso, certificado e materiais extras; as fotos reais dos 3 modelos entram em `data-photo` (veja o comentário no HTML).
- As fotos da Cris nas páginas de curso foram recortadas dos vídeos; troque por fotos oficiais se tiver.
- Completar a política de privacidade (no rodapé dos cursos) com razão social, CNPJ e contato.

## Links da bio

No painel, aba **Links da bio**: crie páginas no formato `institutocrisprado.com.br/<endereço>` (ex.: `/cris`) com foto de capa, nome, botões com miniatura e destaque, títulos de seção e perfis no rodapé.

- Os dados e as fotos ficam no mesmo banco (tabelas `bios` e `bio_images`, criadas sozinhas no primeiro acesso).
- Cada visita e cada clique são contados (últimos 30 dias no painel). A página também carrega o Pixel (PageView e o evento `ClickBio`).
- Links para páginas do site ganham `utm_source=instagram&utm_medium=bio&utm_campaign=<endereço>`, então o lead aparece no painel com essa origem.
- Mudanças aparecem em até 1 minuto (cache da Vercel).
- Endereços que o site já usa (`start-lips`, `admin`, `desafio` etc.) são recusados. A rota fica no `vercel.json` (`rewrites`) e só vale quando não existe arquivo no caminho.
