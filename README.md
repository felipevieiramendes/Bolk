# Bolk

App pessoal para registrar treinos e acompanhar a **consistência**: dias treinados, meta semanal, sequência de semanas e meta do ano.

- HTML, CSS e JavaScript puros, sem build. Funciona direto no GitHub Pages.
- PWA instalável no iPhone e 100% offline depois da primeira abertura.
- Dados salvos só no aparelho (localStorage). **Faça backup de vez em quando** (Ajustes → Exportar backup).

Link (depois de publicado): **https://felipevieiramendes.github.io/bolk/**

## Estrutura

```
index.html              página única do app
manifest.webmanifest    dados de instalação (nome, ícones, cores)
sw.js                   service worker (cache offline) — contém a VERSÃO do app
css/styles.css          visual (tema figo, claro/escuro)
js/core.js              datas, formatação e regras de negócio (funções puras)
js/store.js             armazenamento, migração e validação de backup
js/app.js               telas e interação
fonts/                  Unbounded e Inter (.woff2, licença OFL)
icons/                  ícone em SVG e PNGs 32/180/192/512
tests/index.html        testes das regras (abra no navegador)
```

---

# Guia de publicação, passo a passo

Você vai fazer isso uma vez só. Depois, atualizar é só repetir a parte 5.

## 0. Instalar o Git (só na primeira vez)

O Git ainda não está instalado neste computador.

1. Acesse **https://git-scm.com/download/win** e baixe o instalador ("64-bit Git for Windows Setup").
2. Rode o instalador e clique em **Next** em tudo (as opções padrão servem).
3. **Feche e abra de novo** o PowerShell (ou o terminal do VS Code) para ele enxergar o Git.
4. Confira se deu certo:

   ```powershell
   git --version
   ```

   Deve aparecer algo como `git version 2.xx.x`.

5. Diga ao Git quem é você (aparece no histórico dos commits). Troque pelo seu nome e pelo e-mail da sua conta do GitHub:

   ```powershell
   git config --global user.name "Seu Nome"
   ```

   ```powershell
   git config --global user.email "seu-email@exemplo.com"
   ```

## 1. Criar o repositório `bolk` no GitHub

1. Entre em **https://github.com** com a conta **felipevieiramendes**.
2. No canto superior direito, clique no **+** → **New repository**.
3. Em **Repository name**, escreva: `bolk`
4. Deixe **Public** marcado (o GitHub Pages gratuito exige repositório público).
5. **Não** marque "Add a README", ".gitignore" nem "license" — o projeto já tem os arquivos.
6. Clique em **Create repository**. Deixe essa página aberta.

## 2. Enviar os arquivos com o Git

Abra o PowerShell **dentro da pasta do projeto**. Um jeito fácil: abra a pasta `bolk` no Explorador de Arquivos, clique na barra de endereço, digite `powershell` e aperte Enter.

Agora rode um comando de cada vez:

**a) Transformar a pasta em um repositório Git**

```powershell
git init -b main
```

Cria uma pasta escondida `.git`, onde o Git guarda o histórico. O `-b main` dá o nome `main` para o ramo (branch) principal.

**b) Marcar todos os arquivos para entrar no próximo "pacote"**

```powershell
git add .
```

O ponto significa "tudo nesta pasta". Nada é enviado ainda; você só está separando o que vai no commit.

**c) Criar o commit (uma "foto" do projeto com uma mensagem)**

```powershell
git commit -m "Primeira versão do Bolk"
```

**d) Dizer ao Git onde fica o repositório no GitHub**

```powershell
git remote add origin https://github.com/felipevieiramendes/bolk.git
```

`origin` é só o apelido do endereço remoto. Você faz isso uma vez só.

**e) Enviar (push) para o GitHub**

```powershell
git push -u origin main
```

Na primeira vez, vai abrir uma janela pedindo para entrar no GitHub: escolha **Sign in with your browser** e autorize. O `-u` faz o Git lembrar que `main` vai para `origin`, então das próximas vezes basta `git push`.

Atualize a página do repositório no GitHub: os arquivos devem aparecer lá.

## 3. Ativar o GitHub Pages

1. No repositório, clique em **Settings** (engrenagem, no topo).
2. No menu da esquerda, clique em **Pages**.
3. Em **Build and deployment → Source**, escolha **Deploy from a branch**.
4. Em **Branch**, escolha **main** e a pasta **/ (root)**. Clique em **Save**.
5. Espere 1 ou 2 minutos e recarregue a página. Vai aparecer: "Your site is live at…"

Seu link final: **https://felipevieiramendes.github.io/bolk/**

## 4. Instalar no iPhone

1. No iPhone, abra o link acima no **Safari** (precisa ser o Safari).
2. Espere o app carregar por completo (assim ele salva tudo para funcionar offline).
3. Toque no botão **Compartilhar** (o quadrado com a seta para cima).
4. Role e toque em **Adicionar à Tela de Início**.
5. Confira se o nome está **Bolk** e toque em **Adicionar**.

Pronto: o ícone do Bolk aparece na tela de início e abre em tela cheia, sem a barra do Safari. Depois da primeira abertura ele funciona sem internet.

> Os dados do app instalado ficam separados dos dados do Safari. Use sempre o ícone da tela de início.

## 5. Publicar uma atualização

Quando mudar algum arquivo:

**a) Aumente a versão no `sw.js`** (linha `const VERSION = '1.0.0';`), por exemplo para `'1.0.1'`.
Isso é **obrigatório**: o service worker guarda os arquivos no iPhone, e é a mudança desse número que avisa o iPhone que existem arquivos novos. Se você adicionar um arquivo novo ao projeto, inclua-o também na lista `ASSETS` do `sw.js`.

**b) Envie:**

```powershell
git add .
```

```powershell
git commit -m "Descreva o que mudou"
```

```powershell
git push
```

**c) No iPhone:** espere 1 ou 2 minutos (o GitHub Pages leva um tempinho), abra o Bolk com internet, feche-o (deslize para cima na troca de apps) e abra de novo. A versão nova aparece em **Ajustes → Sobre**. Se ainda mostrar a antiga, repita o abrir/fechar uma vez.

Comando útil para ver o que mudou antes de commitar:

```powershell
git status
```

## 6. Backup — não esqueça!

Os treinos ficam **só no iPhone**. Se você apagar o app da tela de início, trocar de celular ou limpar os dados do Safari, eles somem.

- Vá em **Ajustes → Exportar backup** de vez em quando e salve o arquivo `bolk-backup-AAAA-MM-DD.json` no app **Arquivos** (de preferência no iCloud Drive).
- O Bolk mostra um aviso na tela Início quando o último backup tem mais de 30 dias.
- Para restaurar: **Ajustes → Importar backup** e escolha o arquivo.

---

## Testes

Os testes das regras (meta por dia, porcentagem acima de 100%, semana de domingo a sábado, sequência na virada do ano, ritmo, dezembro de 2026 com meta 9, backup e contraste de cores) ficam em `tests/`. Para rodar, abra `https://felipevieiramendes.github.io/bolk/tests/` depois de publicar.

## Créditos

Fontes [Unbounded](https://github.com/googlefonts/unbounded) e [Inter](https://github.com/rsms/inter), ambas sob a SIL Open Font License 1.1 (veja `fonts/LICENSE-*.txt`).
