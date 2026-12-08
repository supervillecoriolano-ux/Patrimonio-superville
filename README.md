# Patrimônio SuperVille — v2

Sistema de controle de patrimônio da SuperVille: cadastro de todos os bens da loja (placas 000–100+), retirada e devolução de aparelhos com PIN e foto, notificações e painel administrativo.

Hospedagem: **GitHub Pages** · Banco: **Firebase Firestore** (projeto `patrimonio-99fe6`) · Login admin: **usuário e senha próprios do sistema** (sem e-mail).

---

## 🚀 Instalação

> Nada do sistema antigo é apagado. Os patrimônios, os usos em andamento e o histórico antigos são **copiados automaticamente** para o sistema novo na primeira vez que ele abre. Não precisa cadastrar nada de novo.

### 1. Subir os arquivos no GitHub
No repositório do Patrimônio, faça upload de **todos os arquivos deste pacote** (substituindo os antigos com o mesmo nome):

| Arquivo | O que é |
|---|---|
| `index.html` | Lista pública + "Este aparelho" |
| `patrimonio.html` | Página de cada patrimônio (mesmo endereço dos QR Codes já colados) |
| `admin.html` + `admin.js` | Painel administrativo |
| `qr-devolucao.html` | Folha do QR de devolução (só admin) |
| `etiqueta.html` | Impressão de etiquetas QR |
| `core.js` | Núcleo (Firebase, retirada, devolução, notificações, migração automática) |
| `style.css` | Visual |
| `jsqr.min.js` | Leitor de QR Code |
| `manifest.json`, `logo.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Ícone e atalho na tela inicial |
| `firestore.rules` | Regras do banco (para colar no Firebase, passo 3) |

O arquivo antigo `dados.js` **não é mais usado** e pode ser apagado. Aguarde 1–2 minutos para o GitHub Pages atualizar.

### 2. Entrar no painel
1. Abra `https://supervillecoriolano-ux.github.io/<repositório>/admin.html`
2. Entre com o usuário **Airton Gabriel** e a senha combinada.
3. Confira na aba **Patrimônios** se os aparelhos antigos já estão lá. A cópia é automática; se faltar algo, use Configurações → *Buscar dados antigos de novo*.

Novos acessos (usuário e senha) você cria em **Configurações → Acessos ao painel**. Lá também dá para trocar a senha de qualquer pessoa.
Maiúsculas e acentos não importam no usuário: `Airton Gabriel`, `airton gabriel` e `AIRTON GABRIEL` entram do mesmo jeito.

### 3. Publicar as regras do banco
Firebase → **Firestore Database** → aba **Regras** → apague tudo, cole o conteúdo de `firestore.rules` → **Publicar**.
Isso evita que o banco "expire" (o modo de teste do Firebase tem data de validade) e libera só as coleções que o sistema usa.

### 4. Cadastrar os colaboradores
Aba **Colaboradores** → **Novo colaborador**: nome, setor e um **PIN de 4 números**.
Marque **♾️ Uso contínuo** para quem fica com o aparelho o tempo todo (sem prazo de 12h e sem alerta de atraso).

### 5. Notificações no seu celular (opcional, recomendado)
Painel → **Configurações** → *Notificações no celular*: toque em **Gerar**, **Salvar**, instale o app **ntfy** (Play Store / App Store), inscreva-se no mesmo tópico e toque em **Enviar teste**.

### 6. Preparar os celulares da loja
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
- **Esqueceu a senha:** outro administrador troca em Configurações → Acessos ao painel → 🔑 Senha. Se não houver outro administrador: no Firebase → Firestore → coleção `usuarios_admin`, apague o documento do seu usuário. Se a coleção ficar vazia, o acesso inicial do Airton Gabriel volta a valer.
- **Patrimônios antigos não apareceram:** Configurações → *Buscar dados antigos de novo*. O quadro mostra o que foi encontrado.
- **Câmera não abre:** o site precisa ser aberto pelo endereço `https://` (GitHub Pages) e a permissão de câmera liberada no navegador.
- **Mudança não aparece:** o GitHub Pages pode levar alguns minutos; feche e abra a página.

## 🗂️ Estrutura no Firestore
`patrimonios`, `patrimonios_fotos`, `colaboradores`, `usos` (em andamento), `movimentacoes` (histórico + fotos), `notificacoes`, `log` (alterações do admin), `config/geral`, `config/privado` (código do QR), `config/migrado` (marca a cópia automática), `usuarios_admin` (acessos ao painel — a senha fica só como hash).
As coleções do sistema antigo (`usos_ativos`, `historico`, `patrimonios_extra`, `patrimonios_override`...) ficam intactas como backup.
