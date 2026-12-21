import { Bell, Buildings, CameraSlash, ClockCounterClockwise, Cpu, GearSix, Key, LockSimple, Moon, Phone, Pulse, ShieldCheck, SquaresFour, UserSwitch, UsersThree, VideoCamera, Wrench } from '../../components/icons';
import { useState } from 'react';
import { Severity, State, type StateTone } from '../../components/Badges';
import { CameraView } from '../../components/CameraView';
import type { Severity as Sev } from '../../domain/types';

const COLORS: { group: string; items: [string, string][] }[] = [
  { group: 'Superfícies', items: [['--paper', 'Fundo'], ['--sheet', 'Folha'], ['--rule', 'Linha'], ['--rule-strong', 'Linha forte']] },
  { group: 'Texto', items: [['--ink', 'Tinta'], ['--ink-2', 'Tinta 2'], ['--ink-3', 'Tinta 3'], ['--focus', 'Foco']] },
  { group: 'Marca', items: [['--brand', 'Marca'], ['--brand-hover', 'Marca, hover'], ['--brand-deep', 'Marca escura'], ['--brand-wash', 'Marca, fundo']] },
  { group: 'Severidade e estado', items: [['--critical', 'Crítico'], ['--high', 'Alto'], ['--medium', 'Médio'], ['--low', 'Baixo'], ['--ok', 'Ok'], ['--lab', 'Laboratório']] },
  { group: 'Gráficos, ordem fixa', items: [['--chart-1', 'Série 1'], ['--chart-2', 'Série 2'], ['--chart-3', 'Série 3'], ['--chart-4', 'Série 4'], ['--chart-5', 'Série 5'], ['--chart-other', 'Outros']] },
];

const ICONS: [React.ElementType, string][] = [
  [SquaresFour, 'Visão da rede'], [Pulse, 'Central'], [Moon, 'Rondas'], [Buildings, 'Unidades'], [VideoCamera, 'Câmeras'], [Cpu, 'Detecções'],
  [UsersThree, 'Usuários'], [ClockCounterClockwise, 'Auditoria'], [GearSix, 'Configurações'], [CameraSlash, 'Sem imagem'], [Wrench, 'Manutenção'],
  [Phone, 'Ligação'], [UserSwitch, 'Turno'], [Bell, 'Som'], [Key, 'Credencial'], [LockSimple, 'Bloqueado'], [ShieldCheck, 'Validação'],
];

/** Documentação viva dos componentes. Só exibe: não altera nenhuma regra (PRD §6.8). */
export function DesignSystemPage() {
  const [err, setErr] = useState(true);
  const value = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  return (
    <div className="page ds">
      <header className="page__head">
        <div>
          <h1 className="display">Design System</h1>
          <p className="page__sub">Os blocos com que as telas são feitas. Tudo aqui é demonstração e não muda nenhum dado.</p>
        </div>
      </header>

      <section className="sset" aria-labelledby="ds-cor">
        <h2 id="ds-cor" className="sset__title">Cores</h2>
        <p className="small sset__lead">Severidade nunca aparece só pela cor: sempre forma e palavra juntas. O vermelho do logo não é usado na interface para não ser lido como crítico.</p>
        {COLORS.map((g) => (
          <div key={g.group} className="ds__swatches">
            <p className="ds__group">{g.group}</p>
            <ul>
              {g.items.map(([v, label]) => (
                <li key={v}><span className="ds__chip" style={{ background: `var(${v})` }} /><span>{label}<span className="block small muted ds__mono">{v} · {value(v)}</span></span></li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="sset" aria-labelledby="ds-tipo">
        <h2 id="ds-tipo" className="sset__title">Tipografia</h2>
        <div className="ds__type">
          <div><span className="small muted">Instrument Serif · títulos de página</span><p className="display" style={{ margin: 0 }}>Central de Monitoramento</p></div>
          <div><span className="small muted">Instrument Serif · títulos de seção</span><p className="sset__title">Rondas noturnas</p></div>
          <div><span className="small muted">Instrument Sans · interface</span><p style={{ margin: 0 }}>Possível queda no Quarto 12, Unidade Norte, há 2 minutos.</p></div>
          <div><span className="small muted">IBM Plex Mono · só identificadores</span><p className="id" style={{ margin: 0 }}>INC-2026-00401 · cam_un_12</p></div>
          <div><span className="small muted">Números tabulares</span><p className="num" style={{ margin: 0, fontSize: 28 }}>04:37 · 1.064 · 0,89</p></div>
        </div>
      </section>

      <section className="sset" aria-labelledby="ds-sev">
        <h2 id="ds-sev" className="sset__title">Severidade e estado</h2>
        <div className="ds__row">{(['critical', 'high', 'medium', 'low'] as Sev[]).map((s) => <Severity key={s} level={s} />)}</div>
        <div className="ds__row">
          {([['ok', 'Com imagem'], ['warn', 'Instável'], ['bad', 'Sem imagem'], ['unknown', 'Sem dados'], ['neutral', 'Agrupada']] as [StateTone, string][]).map(([t, l]) => <State key={t} tone={t}>{l}</State>)}
        </div>
      </section>

      <section className="sset" aria-labelledby="ds-btn">
        <h2 id="ds-btn" className="sset__title">Botões</h2>
        <div className="ds__row">
          <button className="btn btn--primary" type="button">Assumir</button>
          <button className="btn btn--danger" type="button">Confirmar evento</button>
          <button className="btn btn--secondary" type="button">Falso alerta</button>
          <button className="btn btn--quiet" type="button">Cancelar</button>
          <button className="btn btn--primary" type="button" disabled>Indisponível</button>
        </div>
        <p className="small muted">Um botão principal por tela. Vermelho só para a ação que confirma um evento crítico. Nenhum botão sem função.</p>
      </section>

      <section className="sset" aria-labelledby="ds-form">
        <h2 id="ds-form" className="sset__title">Campos</h2>
        <div className="ds__form">
          <div className="field"><label htmlFor="ds-a">Nome do ambiente</label><input id="ds-a" className="input" defaultValue="Quarto 12" /><p className="field__hint">Como a equipe chama o ambiente.</p></div>
          <div className="field">
            <label htmlFor="ds-b">Câmera</label>
            <input id="ds-b" className="input" defaultValue="cam 12" aria-invalid={err} aria-describedby={err ? 'ds-b-e' : undefined} />
            {err && <p className="field__error" id="ds-b-e">Use o formato cam_un_14.</p>}
            <button type="button" className="link small" onClick={() => setErr(!err)}>{err ? 'Ver sem erro' : 'Ver com erro'}</button>
          </div>
          <div className="field"><label htmlFor="ds-c">Unidade</label><select id="ds-c" className="input"><option>Unidade Norte</option><option>Unidade Sul</option></select></div>
        </div>
      </section>

      <section className="sset" aria-labelledby="ds-num">
        <h2 id="ds-num" className="sset__title">Números</h2>
        <div className="figures figures--3">
          <div className="figure"><span className="figure__label">Abertos agora</span><span className="figure__value">4</span><span className="figure__note">1 crítico na fila</span></div>
          <div className="figure"><span className="figure__label">Tempo até assumir</span><span className="figure__value">1:54<small>min</small></span><span className="figure__note"><span className="down-good">−0:18</span> vs. semana anterior</span></div>
          <div className="figure"><span className="figure__label">Conformidade</span><span className="figure__value">N/D</span><span className="figure__note">Sem parâmetro: dado faltante não vira 0 nem 100</span></div>
        </div>
      </section>

      <section className="sset" aria-labelledby="ds-cam">
        <h2 id="ds-cam" className="sset__title">Imagem de câmera</h2>
        <div className="ds__cams">
          <figure><CameraView code="cam_ds_01" kind="quarto" size="sm" /><figcaption className="small">Ao vivo (simulado)</figcaption></figure>
          <figure><CameraView code="cam_ds_02" kind="quarto" size="sm" at={Date.UTC(2026, 11, 21, 5, 10)} event="bed_exit" score={0.72} /><figcaption className="small">Noite, infravermelho, com caixa do modelo</figcaption></figure>
          <figure><CameraView code="cam_ds_03" kind="corredor" size="sm" state="frozen" at={Date.now() - 40 * 60000} note="Último quadro há 40 min" /><figcaption className="small">Sem imagem</figcaption></figure>
          <figure><CameraView code="cam_ds_04" kind="banheiro" size="sm" /><figcaption className="small">Banheiro: sem câmera</figcaption></figure>
        </div>
      </section>

      <section className="sset" aria-labelledby="ds-ico">
        <h2 id="ds-ico" className="sset__title">Ícones</h2>
        <p className="small sset__lead">Solar, de 480 Design (licença CC BY 4.0): linha nos estados normais, versão cheia para severidade e item ativo. 16 a 20 px; ícone sempre acompanha texto ou tem rótulo para leitor de tela.</p>
        <ul className="ds__icons">{ICONS.map(([I, l]) => <li key={l}><I size={20} aria-hidden="true" /><span className="small">{l}</span></li>)}</ul>
      </section>

      <section className="sset" aria-labelledby="ds-voz">
        <h2 id="ds-voz" className="sset__title">Como escrever</h2>
        <ul className="ds__voice">
          <li><span className="t-ok">Use</span> “Cobertura visual indisponível neste ambiente”<span className="small muted block">em vez de “residente sem monitoramento”</span></li>
          <li><span className="t-ok">Use</span> “Ronda não identificada no período esperado”<span className="small muted block">em vez de “funcionário não fez a ronda”</span></li>
          <li><span className="t-ok">Use</span> “Score de detecção”<span className="small muted block">em vez de “% de certeza” ou “probabilidade de queda”</span></li>
          <li><span className="t-ok">Use</span> “Sem dados” ou “N/D”<span className="small muted block">nunca 0 ou 100 para dado que não existe</span></li>
        </ul>
      </section>
    </div>
  );
}
