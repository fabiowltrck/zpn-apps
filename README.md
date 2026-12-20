# Projetos Z — site de downloads

Site estático publicado com **GitHub Pages** em `https://fabiowltrck.github.io/zpn-apps/`.

## Estrutura

```
index.html                 hub com cards, filtros, busca e FAQ
styles.css                 sistema visual (tema escuro/claro, animações, galeria)
app.js                     tema, menu, filtros, abas, lightbox, cópia do hash
assets/                    ícones dos apps
assets/shots/*.jpg         capturas reais das interfaces (3 por app)
zpn/index.html             página do ZPN
zplaybook/index.html       página do Z Playbook
zenithbooks/index.html     página do Zenith Books
zkompas/index.html         página do Z Kompas
zenith/index.html          página do ZENITH
favicon.png / favicon.ico  ícone do site
```

Cada página de app traz: escopo, capturas reais em galeria com lightbox, visão geral,
novidades, instalação, FAQ, hash SHA-256 copiável e link para a Release.

Os AppImages **não** ficam no repositório (o Pages serve arquivos estáticos pequenos).
Eles são publicados como assets das **Releases**.

## Escopo

O **ZPN** é voltado a um modelo de negócio específico (Amway / Z Polski Network).
Isso está destacado no hub e na página do app. Os outros quatro são ferramentas de
uso geral — o texto foi escrito para não sugerir o contrário.

## Como atualizar para uma nova versão

1. Gere o novo `.AppImage` e o `.sha256` no build do app.
2. Crie uma Release em `fabiowltrck/zpn-apps` (tag ex.: `zpn-v8.1.93`) e envie os dois arquivos.
3. Edite o card do app em `index.html` e a página em `<app>/index.html`:
   - badge de versão (`vX.Y.Z`)
   - links de download e SHA-256 com a nova tag
   - hash exibido em `[data-field="hash-code"]`
   - nome do arquivo no cartão lateral
   - item mais recente da timeline de novidades
4. Se houver novas capturas, substitua os JPGs em `assets/shots/<app>-N.jpg`.
5. Faça commit/push na `main`. O Pages republica automaticamente.

> `app.js` também tenta atualizar versão e links consultando a API de Releases.
> Se a consulta falhar, o conteúdo estático continua válido.

## Conferência de integridade

```bash
sha256sum -c ZPN-8.1.92-x86_64.AppImage.sha256
```

## Publicação (referência)

- Repo: `fabiowltrck/zpn-apps` (público)
- Pages: branch `main`, pasta `/ (root)`
- Releases: uma por app/versão, com o `.AppImage` e o `.sha256`
- Tags atuais: `zpn-v8.1.92`, `zplaybook-v1.0.4`, `zenithbooks-v0.1.1`,
  `zkompas-v1.1.0`, `zenith-v1.1.48`
