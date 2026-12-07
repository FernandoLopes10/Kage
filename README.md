# Kage — Evolua nas sombras

Sistema pessoal de missões e ranks inspirado em Solo Leveling. O Rank é calibrado no seu desempenho real (força, resistência, foco e disciplina) e convertido numa escala de 18 personagens de anime, em 6 classes (E → S).

É um PWA: funciona offline, instala na tela inicial do celular e guarda os dados **só no aparelho**.

## Instalar no Android (GitHub Pages, gratuito)

1. Crie uma conta em github.com (se ainda não tiver).
2. Clique em **New repository**, dê o nome `kage`, marque **Public** e crie.
3. Na página do repositório, clique em **uploading an existing file** e arraste **todo o conteúdo** desta pasta (`index.html`, `manifest.webmanifest`, `sw.js` e as pastas `css`, `js`, `icons`). Clique em **Commit changes**.
4. Vá em **Settings → Pages**. Em *Branch*, escolha `main` e `/ (root)` e clique em **Save**.
5. Depois de 1 ou 2 minutos, o endereço aparece no topo da página: `https://SEU-USUARIO.github.io/kage/`.
6. Abra esse endereço no **Chrome do Android** → menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").

Para usar em outro celular, basta abrir o mesmo endereço. Cada aparelho tem o seu próprio progresso. Para levar o seu progresso junto, use **Mais → Backup → Exportar** num aparelho e **Importar** no outro.

> Alternativa rápida para testar: em app.netlify.com/drop, arraste a pasta inteira. O site sai na hora (crie uma conta para ele não expirar).

## Atualizar para uma versão nova

1. No repositório do GitHub, clique em **Add file → Upload files**.
2. Arraste de novo **todo o conteúdo** da pasta nova (arquivos e as pastas `css`, `js`, `icons`). O GitHub substitui os arquivos com o mesmo nome.
3. Clique em **Commit changes** e espere 1 a 2 minutos.
4. No celular, abra o Kage e **feche e abra de novo** (às vezes duas vezes). O app troca de versão sozinho e os seus dados são migrados automaticamente.

Por segurança, antes de atualizar, exporte um backup em **Mais → Backup → Exportar**.

## Testar no PC

```bash
python3 -m http.server 8080
# abra http://localhost:8080
```

## Como funciona

| Parte | Regra |
|---|---|
| Calibração | Um dia: perfil, provas de força e resistência, questionários de foco e disciplina, rotina |
| Notas | 0–100 por dimensão, comparadas com tabelas por idade e sexo (fontes em `js/data/norms.js`) |
| Estágios | 1–15 pela nota (6 pontos cada). Classe S (16–18) exige nota ≥ 90 e 1, 2 e 3 meses de Disciplina B+ |
| Rank geral | Média das 4 dimensões. 2 classes de diferença → aviso; 3+ → promoção travada |
| XP e nível | Nível N exige 100·N^1,5 XP. O XP histórico nunca cai; penalidades viram dívida |
| Reincidência | Aviso → Advertência → Punição → Perigo → Zona de Penalidade (24 h, senão Disciplina −1) |
| Selo | 14 dias sem registro numa dimensão → selada até o reteste (queda máxima de 1 estágio) |
| Semanais | Treinos, 8 sessões de foco e 80% das missões; 40 XP cada, no domingo |
| Testes pendentes | "Nunca fiz / não sei" deixa o teste pendente: dimensão não avaliada (fora do Rank) ou provisória, e uma missão de avaliação opcional (30 XP) |
| Fichas | Fichas de treino com séries × repetições, sugeridas por dia; o registro abre com as últimas cargas |

**Importante:** dias sem abrir o app e sem descanso declarado contam como falha. Antes de viajar, declare **imprevisto** em *Mais → Declarar descanso*.

## Estrutura

```
index.html, manifest.webmanifest, sw.js   PWA
css/style.css                             visual "janela do Sistema"
js/core/                                  regras (funções puras, testadas)
js/data/                                  escala, normas, catálogo de missões, 876 exercícios
js/ui/                                    telas
tests/                                    testes (node --test)
tools/                                    gerador do banco de exercícios e teste de interface
```

Para editar personagens, normas ou missões, altere os arquivos em `js/data/` e, se publicou no GitHub Pages, troque `kage-v1` por `kage-v2` em `sw.js` para os celulares baixarem a versão nova.

## Testes

```bash
node --test                 # 86 testes das regras
python3 tools/smoke.py      # percorre a interface no Chrome (requer Playwright)
python3 tools/smoke.py /tmp/shots backup-v1.json   # também testa a migração de um backup antigo
```

## Créditos

Exercícios: free-exercise-db (domínio público). Normas: StrengthLevel, ACSM/Topend Sports, Cooper (1968), Strand et al. (2014), USPIS/BYU (aproximado). Questionários de autoria própria inspirados na Escala Breve de Autocontrole (Tangney et al., 2004). Personagens pertencem aos seus autores; uso pessoal.
