# Arte & Cuidar — Central Inteligente de Monitoramento

Monorepo da central de monitoramento (alertas de câmeras revisados por operadores humanos 24h).
Especificação: `ARTE_E_CUIDAR_PRD_HANDOFF_CLAUDE.md` (fora do repositório, na pasta do projeto).

> Ambiente de laboratório: todos os eventos, pessoas e números são sintéticos. Nenhuma câmera real está conectada.

## Estrutura

```
apps/web/        Interface (React 19 + TypeScript + Vite)
```

Próximas pastas, conforme o PRD §8.2: `services/api` (FastAPI), `services/edge`, `packages/contracts`, `db/migrations`, `infra`, `docs`.

## Rodar a interface

```bash
cd apps/web
npm ci
npm run dev        # http://localhost:5173
npm test           # Vitest
npm run build      # checagem de tipos + build de produção
```

## Entrar no laboratório

Em `/entrar`, use “Entrar como, no laboratório” ou o formulário com um e-mail sintético, como `bruno@lab.arteecuidar.test`, e a senha `laboratorio`.
Isso não é credencial real: só existe neste navegador e será substituído pelo Supabase Auth (convite, MFA, sem cadastro público).

Quem entra e o que vê é definido pelo **proprietário** (Bruno) em **Usuários e acessos** (`/usuarios`): convite com validade, perfil base (Proprietário, Administrador, Gestor de unidade, Supervisor, Operador, Auditor), unidades e acesso por módulo (sem acesso, ver, ver e editar). A rede sempre mantém ao menos um proprietário ativo, e só proprietário cria proprietário. Regras em `src/domain/access.ts` e `src/domain/users.ts`.

Prévia publicada: https://contatocausium.github.io/arte-e-cuidar-central/ (branch `gh-pages`, dados sintéticos).

## O que já existe

- **Central 24h** (`/central`): fila por severidade e espera, evidência ilustrativa, próximo passo contextual, nota do operador, linha do tempo, atalhos 1–5, J/K, N e ?.
- **Visão da rede** (`/`): indicadores com denominador e comparação, atenções, eventos por hora, tempo até assumir (mediana e P95) e tabela por unidade.
- **Entrar** (`/entrar`): e-mail e senha com erro que não revela se o e-mail existe, recuperação de senha com resposta única, perfis de laboratório.
- **Unidades e residentes** (`/unidades`): unidades com ambientes, leitos e câmeras; residentes com dados mínimos, busca, filtros e paginação; troca de quarto por vigência; desativação com motivo, sem apagar histórico; banheiro bloqueado; permissões por perfil e unidade (`src/domain/registry.ts`, `src/domain/access.ts`).
- Máquina de estados do incidente com controle de concorrência otimista (`src/domain/incidentMachine.ts`) e testes.
- Simulador de eventos sintéticos no navegador (será substituído pela ingestão autenticada da API).

## Stack

React 19 + TypeScript + Vite na interface; Supabase (Postgres com RLS por organização e unidade, Auth com convite e MFA, Realtime, Storage privado, Edge Functions) no servidor; migrações em `supabase/migrations`; Vitest e Playwright.
Feito primeiro para a Arte & Cuidar, com a base pronta para várias organizações no futuro.

## Linguagem visual

Papel quente, linhas finas e tipografia no lugar de caixas e pílulas coloridas.
Instrument Serif nos títulos, Instrument Sans na interface, IBM Plex Mono só para IDs.
Ícones Phosphor. Severidade é forma + palavra, sem fundo. A única marca de laboratório é a faixa no topo.

## Requisitos registrados

- [Máscara nas partes íntimas em câmeras de banheiro](docs/requisitos/banheiro-mascara.md): banheiros continuam desligados.
