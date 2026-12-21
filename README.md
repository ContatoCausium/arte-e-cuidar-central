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

## O que já existe

- **Central 24h** (`/central`): fila por severidade e espera, evidência ilustrativa, próximo passo contextual, nota do operador, linha do tempo, atalhos 1–5, J/K, N e ?.
- **Visão da rede** (`/`): indicadores com denominador e comparação, atenções, eventos por hora, tempo até assumir (mediana e P95) e tabela por unidade.
- Máquina de estados do incidente com controle de concorrência otimista (`src/domain/incidentMachine.ts`) e testes.
- Simulador de eventos sintéticos no navegador (será substituído pela ingestão autenticada da API).

## Linguagem visual

Papel quente, linhas finas e tipografia no lugar de caixas e pílulas coloridas.
Instrument Serif nos títulos, Instrument Sans na interface, IBM Plex Mono só para IDs.
Ícones Phosphor. Severidade é forma + palavra, sem fundo. A única marca de laboratório é a faixa no topo.
