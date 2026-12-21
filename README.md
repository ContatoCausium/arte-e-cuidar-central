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

Em `/entrar`, escolha um dos perfis de laboratório (entram sem senha) ou use o formulário com um e-mail sintético, como `admin@lab.arteecuidar.test`, e a senha `laboratorio`.
Isso não é credencial real: só existe neste navegador e será substituído pelo Supabase Auth (convite, MFA, sem cadastro público).

| Perfil | O que vê |
|---|---|
| Administrador da rede | Todas as unidades; cria e edita cadastro |
| Gestor de unidade | Só a Unidade Norte; edita o cadastro dela |
| Operador da central | Todas as unidades em leitura; entra direto na Central 24h |
| Auditor | Leitura |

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
