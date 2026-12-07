# Biblioteca da Fofura 💗📚

Uma biblioteca digital pessoal para guardar os livros lidos, os que estão sendo lidos e os que ainda vão ser lidos, num cantinho rosa e delicado que funciona no celular e no computador.

## O que ela pode fazer

- **Adicionar livros pesquisando pelo nome ou ISBN.** Capa, autor, páginas, editora e sinopse são preenchidos automaticamente (Google Livros e Open Library).
- **Ler o código de barras** com a câmera para achar o livro (Android/Chrome).
- **Tirar foto da capa** pelo celular quando o livro não tiver capa na internet.
- **Status** (quero ler, lendo, lido), **notas com meia estrela**, **favoritos** e **impressões pessoais**.
- **Progresso de leitura** página a página, com porcentagem. Quando chega na última página, o livro vira "lido" e chovem coraçõezinhos 💕
- **Trechos favoritos** de cada livro, com um trecho diferente aparecendo no Início a cada dia.
- **Meta de leitura do ano**, sugestão de próxima leitura (🎲 para sortear outra) e um **recadinho** personalizado no topo do Início.
- **Estante** com busca instantânea, filtros por status, gênero e favoritos, ordenação, e visualização em capas ou em lista.
- **Página de autores** com todos os livros de cada um.
- **Estatísticas**: livros por mês, gêneros, autores mais lidos, notas e recordes.
- **Modo noturno**, **instalação como app** (ícone na tela inicial) e **backup** para baixar e importar.
- O botão "voltar" do celular fecha janelas, como num app de verdade.
- **Estante com prateleiras** 📚: os livros aparecem de lombada, com altura e grossura de verdade (pelo número de páginas), enfeites e "N livros · X% lidos" no topo.
- **Escanear a lombada** com a câmera: moldura guia, modo **Manual** ou **Auto** (tira a foto sozinho quando a imagem fica parada), lanterna, ajuste dos 4 cantos e prévia do livro em 3D. Depois ela tenta ler o título da lombada e busca o livro.
- **Livro em 3D** que gira com o dedo, montado com as fotos de **capa, lombada, borda, contracapa, topo e base** (cada uma pode ser escaneada, escolhida da galeria ou removida; a capa também pode vir da internet).
- **Sessões de leitura** com cronômetro (continua contando mesmo fechando a janela), página onde parou, tempo total e ritmo em páginas por hora.

---

## Como publicar na Vercel (uns 10 minutos, grátis)

Os livros ficam salvos num banco na nuvem (**Upstash Redis**, plano grátis, conectado pela própria Vercel). Assim, o que ela adicionar no celular aparece no computador, e vice-versa.

### 1. Colocar o projeto no GitHub
1. Crie um repositório novo no GitHub (pode ser **privado**).
2. Envie todos os arquivos desta pasta (a pasta `node_modules` e o arquivo `db.json` não precisam ir; o `.gitignore` já cuida disso).

### 2. Criar o projeto na Vercel
1. Entre em [vercel.com](https://vercel.com) com a sua conta do GitHub.
2. Clique em **Add New… → Project** e importe o repositório.
3. Não mude nada nas configurações (o `vercel.json` já cuida disso) e clique em **Deploy**.

### 3. Conectar o banco de dados (importante!)
1. No projeto da Vercel, abra a aba **Storage**.
2. Clique em **Create Database** (ou **Browse Marketplace**) e escolha **Upstash → Redis** (plano **Free**).
3. Conecte o banco ao projeto (botão **Connect Project**). Isso cria sozinho as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
4. Vá em **Deployments**, clique nos três pontinhos do último deploy e escolha **Redeploy**.

Pronto! O endereço fica algo como `https://biblioteca-da-fofura.vercel.app`.

> Se abrir o site e aparecer **"Quase pronto! 🛠️"**, é porque o banco ainda não foi conectado ou falta o **Redeploy** do passo 3.

### 4. Instalar no celular dela
- **iPhone:** abrir o link no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**.
- **Android:** abrir no **Chrome** → menu **⋮** → **Instalar app** / **Adicionar à tela inicial**.
- **Computador:** no Chrome ou Edge, ícone de instalar na barra de endereço.

---

## (Opcional) Deixar o cantinho secreto, sem login

O site não tem login. Quem souber o endereço consegue abrir. Para que só ela consiga ver e mexer, crie uma "palavra secreta":

1. Na Vercel: **Settings → Environment Variables** → adicione `CHAVE_ACESSO` com uma palavra difícil (ex.: `lua-de-morango-2026`).
2. Faça **Redeploy**.
3. Mande para ela o link especial **uma vez em cada aparelho**:
   `https://SEU-SITE.vercel.app/?chave=lua-de-morango-2026`

O aparelho guarda a chave e ela nunca mais precisa digitar nada. Se o app instalado no iPhone pedir a palavra, é só digitar uma vez na tela que aparece.

---

## Testar no seu computador

```bash
npm install
npm run dev
```

Abra `http://localhost:3001`. Sem as variáveis do Redis, os livros ficam no arquivo `db.json` desta pasta. Ele serve só para testar; na Vercel os dados ficam na nuvem.

Se você já tinha livros no `db.json` da versão antiga, eles continuam funcionando aqui. Para levá-los para a versão publicada, abra o site publicado em **Ajustes → Importar backup** e escolha o `db.json`.

## Estrutura

```
api/index.js        → função serverless da Vercel (recebe todas as rotas /api)
lib/app.js          → rotas da API (livros, capas, configurações, importação)
lib/storage.js      → onde os dados ficam (Upstash Redis ou db.json local)
public/             → o site (HTML, CSS, JS, ícones, manifest e service worker)
dev-server.js       → servidor para testar localmente
vercel.json         → configuração da Vercel
```

## Personalizar

- **Cores:** no começo do `public/style.css` (variáveis `--rosa`, `--lilas` etc., para o tema claro e para o escuro).
- **Gêneros sugeridos:** `GENEROS_PADRAO` no começo do `public/app.js`.
- Depois de mudar o visual, aumente a versão em `public/service-worker.js` (`VERSAO`) para os aparelhos pegarem a novidade na hora.

> Feito com carinho, porque cada livro guarda uma história. 💗
