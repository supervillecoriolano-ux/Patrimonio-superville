# Patrimônio SuperVille — v2

Sistema de controle de patrimônio da SuperVille: cadastro de todos os bens da loja (placas 000–100+), retirada e devolução de aparelhos com PIN e foto, notificações e painel administrativo.

Hospedagem: **GitHub Pages** · Banco: **Firebase Firestore** (projeto `patrimonio-99fe6`) · Login admin: **Firebase Authentication**.

---

## 🚀 Instalação (fazer nesta ordem)

> Nada do sistema antigo é apagado. Os dados antigos continuam no Firebase e são copiados para o formato novo no passo 4.

### 1. Ativar o login no Firebase (único passo no console antes de subir)
1. Abra o [Console do Firebase](https://console.firebase.google.com) → projeto **patrimonio-99fe6**.
2. Menu **Authentication** → **Começar** (se aparecer) → aba **Método de login** → **E-mail/senha** → **Ativar** → Salvar.

> O sistema usa **usuário e senha** (sem e-mail). Por baixo, o Firebase guarda o usuário como `usuario@patrimonio.local`. Você não precisa se preocupar com isso, mas é esse o nome que aparece no console.

### 2. Subir os arquivos no GitHub
No repositório do Patrimônio, faça upload de **todos os arquivos deste pacote** (substituindo os antigos com o mesmo nome):

| Arquivo | O que é |
|---|---|
| `index.html` | Lista pública + "Este aparelho" |
| `patrimonio.html` | Página de cada patrimônio (mesmo endereço dos QR Codes já colados) |
| `admin.html` + `admin.js` | Painel administrativo |
| `qr-devolucao.html` | Folha do QR de devolução (só admin) |
| `etiqueta.html` | Impressão de etiquetas QR |
| `core.js` | Núcleo (Firebase, retirada, devolução, notificações) |
| `style.css` | Visual |
| `jsqr.min.js` | Leitor de QR Code |
| `manifest.json`, `logo.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Ícone e atalho na tela inicial |
| `firestore.rules` | Regras de segurança (para colar no Firebase, passo 6) |

O arquivo antigo `dados.js` **não é mais usado** — pode apagar depois da importação.

Aguarde 1–2 minutos para o GitHub Pages atualizar.

### 3. Criar o seu acesso de administrador
1. Abra `https://supervillecoriolano-ux.github.io/<repositório>/admin.html`
2. Toque em **🔧 Primeira configuração: criar administrador**.
3. Preencha seu nome, um **usuário** (ex: `airton`) e uma **senha** (mín. 6 caracteres) → **Criar e entrar**.

Esse botão só aparece até o primeiro administrador ser criado. Os próximos você adiciona em **Configurações → Administradores**.

### 4. Importar os dados antigos
No Painel, toque em **Importar dados antigos** → **Importar agora**.
Isso traz os celulares (incluindo os cadastrados e editados no admin antigo), os usos em andamento e o histórico. O CPF **não** é trazido.

> Faça os passos 2, 3 e 4 em sequência, de preferência num horário tranquilo: entre o upload e a importação, a lista aparece vazia.

### 5. Cadastrar os colaboradores
Aba **Colaboradores** → **Novo colaborador**: nome, setor e um **PIN de 4 números**.
Marque **♾️ Uso contínuo** para quem fica com o aparelho o tempo todo (sem prazo de 12h e sem alerta de atraso).

### 6. Publicar as regras de segurança ⚠️ importante
1. Firebase → **Firestore Database** → aba **Regras**.
2. Apague tudo, cole o conteúdo do arquivo `firestore.rules` → **Publicar**.

Depois disso, ninguém mais consegue ler fotos, histórico ou notificações sem estar logado como admin.

### 7. Notificações no seu celular (opcional, recomendado)
Painel → **Configurações** → *Notificações no celular*: toque em **Gerar**, **Salvar**, instale o app **ntfy** (Play Store / App Store), inscreva-se no mesmo tópico e toque em **Enviar teste**.

### 8. Preparar os celulares da loja
Em cada celular patrimoniado: escaneie o QR colado nele (ou abra `patrimonio.html?id=001`) → toque em **📌 Este celular é o #001 — fixar na tela inicial** → siga as instruções para criar o atalho.
A partir daí, ao abrir o atalho, o celular já mostra **Retirar** / **Devolver** no topo.

---

## 📱 Como funciona no dia a dia

**Retirar:** Retirar → escolhe o nome → digita o PIN → (motivo opcional) → selfie → confirmar.
**Devolver:** Devolver → escaneia o QR de devolução do escritório → PIN → "Tudo certo" ou "Com problema" → confirmar.

- Cada colaborador fica com **um aparelho por vez**.
- Atrasos geram notificação automática (quando qualquer tela do sistema está aberta: celulares, lista ou painel).
- O admin pode **receber a devolução** manualmente e **ajustar o prazo** (estender ou tornar contínuo) pelo Painel.

## 🛠️ Painel administrativo
- **Painel:** quem está com o quê agora (com foto), atrasos, últimas notificações.
- **Patrimônios:** lista com busca e filtros, **visão de placas 000–100** (toque numa placa livre para cadastrar), duplicar, "salvar e cadastrar outro", foto, exportar planilha, etiquetas QR.
- **Colaboradores:** cadastro com PIN, uso contínuo, ativar/desativar.
- **Histórico:** movimentações por período com fotos, exportação, e registro de alterações feitas por admins.
- **Notificações:** central com retiradas, devoluções, atrasos e problemas.
- **Configurações:** prazo padrão, exigir foto/QR, retirada sem cadastro, ntfy, avisos do navegador, QR de devolução, categorias/setores, administradores, troca de senha, importação.

## ❓ Problemas comuns
- **Esqueceu a senha:** outro administrador pode liberar um novo acesso em Configurações → Administradores, com outro usuário. Se não houver outro admin: Firebase → Authentication → Usuários → apague `seuusuario@patrimonio.local` → **Adicionar usuário** com o mesmo `seuusuario@patrimonio.local` e uma senha nova. Pronto, já entra com a senha nova.
- **"O login por usuário e senha ainda não foi ativado":** faltou o passo 1.
- **"auth/unauthorized-domain" no login:** Firebase → Authentication → Configurações → Domínios autorizados → adicionar `supervillecoriolano-ux.github.io`.
- **Câmera não abre:** o site precisa ser aberto pelo endereço `https://` (GitHub Pages) e a permissão de câmera liberada no navegador.
- **Mudança não aparece:** o GitHub Pages pode levar alguns minutos; feche e abra a página.

## 🗂️ Estrutura no Firestore
`patrimonios`, `patrimonios_fotos`, `colaboradores`, `usos` (em andamento), `movimentacoes` (histórico + fotos), `notificacoes`, `log` (alterações do admin), `config/geral`, `config/privado` (código do QR), `config/instalado`, `admins` (ID = `usuario@patrimonio.local`).
As coleções do sistema antigo (`usos_ativos`, `historico`, `patrimonios_extra`, `patrimonios_override`...) ficam intactas como backup.
