# Página de downloads — ZPN Apps

Site estático publicado com **GitHub Pages** em `https://fabiowltrck.github.io/zpn-apps/`.

## Estrutura

- `index.html` — página principal (cards dos apps)
- `styles.css` / `app.js` — estilo e comportamento
- `assets/` — ícones

Os AppImages **não** ficam no repositório (o Pages tem limite de ~100 MB por arquivo). Eles são publicados como assets das **Releases**.

## Como atualizar para uma nova versão

1. Gere o novo `.AppImage` e o `.sha256` no build do app (como já é feito hoje).
2. Crie uma nova Release no repositório `fabiowltrck/zpn-apps` (tag ex.: `zpn-v8.1.93`) e envie os dois arquivos como assets.
3. Edite `index.html`:
   - atualize o badge de versão (`vX.Y.Z`)
   - atualize os links de download/SHA-256 para a nova tag
   - atualize o hash exibido no `<code class="hash-code">`
4. Faça commit/push na `main`. O Pages republica automaticamente.

## Conferência de integridade

```bash
sha256sum -c ZPN-8.1.92-x86_64.AppImage.sha256
```

## Publicação inicial (referência)

- Repo: `fabiowltrck/zpn-apps` (público)
- Pages: branch `main`, pasta `/ (root)`
- Releases: uma por app/versão, com o `.AppImage` e o `.sha256`
