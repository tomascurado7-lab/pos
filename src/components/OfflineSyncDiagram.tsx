import React, { useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

interface SyncStage {
  id: 'terminal' | 'queue' | 'engine' | 'cloud';
  index: string;
  label: string;
  title: string;
  summary: string;
  detail: string;
}

const STAGES: SyncStage[] = [
  {
    id: 'terminal',
    index: '01',
    label: 'Terminal POS',
    title: 'Venda com identificador único',
    summary:
      'Cada registo gerado no balcão ou no telemóvel recebe um código clientOperationId único (op_...) no momento do clique.',
    detail: 'Funciona com leitor USB, câmara ou pesquisa rápida.',
  },
  {
    id: 'queue',
    index: '02',
    label: 'Fila IndexedDB',
    title: 'Persistência imediata no dispositivo',
    summary:
      'Sem ligação à internet, a operação é gravada localmente em IndexedDB e permanece intacta mesmo após fechar o navegador ou reiniciar o aparelho.',
    detail: 'Catálogo de produtos guardado em cache para consulta instantânea.',
  },
  {
    id: 'engine',
    index: '03',
    label: 'Sincronização',
    title: 'Retoma automática e idempotente',
    summary:
      'Assim que a rede regressa, a fila é drenada por ordem. O identificador único impede vendas duplicadas caso a ligação oscile a meio.',
    detail: 'Cada envio fica registado no histórico de sincronização.',
  },
  {
    id: 'cloud',
    index: '04',
    label: 'Cloud Firestore',
    title: 'Stock, caixa e auditoria unificados',
    summary:
      'Após validação pelas regras de segurança do estabelecimento, o saldo de caixa, o stock e os relatórios atualizam em todas as filiais.',
    detail: 'Isolamento estrito por organização (orgId).',
  },
];

export const OfflineSyncDiagram: React.FC = () => {
  const [activeId, setActiveId] = useState<SyncStage['id']>('queue');
  const [offlineSim, setOfflineSim] = useState(true);

  const activeStage = STAGES.find((s) => s.id === activeId) ?? STAGES[1];

  const plateStroke = (id: SyncStage['id']) =>
    activeId === id
      ? 'stroke-emerald-700 dark:stroke-emerald-400'
      : 'stroke-slate-300 dark:stroke-slate-700';

  const plateFill = (id: SyncStage['id']) =>
    activeId === id
      ? 'fill-emerald-50/90 dark:fill-emerald-950/55'
      : 'fill-white dark:fill-slate-900';

  const sideFill = (id: SyncStage['id']) =>
    activeId === id
      ? 'fill-emerald-100/90 dark:fill-emerald-900/45'
      : 'fill-slate-100 dark:fill-slate-800/90';

  return (
    <section
      id="sincronizacao"
      aria-labelledby="sync-diagram-title"
      className="w-full border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 py-20 md:py-28"
    >
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Copy + Interactive Stage Selector */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
              Arquitetura offline-first
            </p>
            <h2
              id="sync-diagram-title"
              className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            >
              A fila nunca perde uma venda quando a rede cai.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Selecione uma camada do diagrama ou simule o estado da ligação para ver como os dados atravessam o sistema.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOfflineSim((v) => !v)}
              aria-pressed={offlineSim}
              className={`press-scale inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border text-xs font-semibold ${
                offlineSim
                  ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              }`}
            >
              {offlineSim ? (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  Simulação: Sem internet (em fila)
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  Simulação: Ligação ativa (sincronizado)
                </>
              )}
            </button>
          </div>

          <div role="tablist" aria-label="Camadas da sincronização offline" className="grid grid-cols-2 gap-2">
            {STAGES.map((stage) => {
              const selected = stage.id === activeId;
              return (
                <button
                  key={stage.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveId(stage.id)}
                  className={`press-scale text-left min-h-[44px] px-3.5 py-2.5 rounded-lg border transition-colors ${
                    selected
                      ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`block font-mono text-[11px] tabular-nums ${
                      selected ? 'text-emerald-400 dark:text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {stage.index}
                  </span>
                  <span className="block text-xs font-semibold">{stage.label}</span>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            aria-live="polite"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
          >
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Camada {activeStage.index} · {activeStage.label}
            </p>
            <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {activeStage.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {activeStage.summary}
            </p>
            <p className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              {activeStage.detail}
            </p>
          </div>
        </div>

        {/* Technical Isometric SVG Blueprint */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-8">
            <svg
              viewBox="0 0 640 440"
              role="img"
              aria-label="Diagrama isométrico das quatro camadas de sincronização offline do POS UNIVERSAL"
              className="w-full h-auto overflow-visible"
            >
              {/* Faint blueprint grid */}
              <g className="stroke-slate-100 dark:stroke-slate-800/70" strokeWidth="1">
                <line x1="80" y1="360" x2="560" y2="360" />
                <line x1="120" y1="390" x2="520" y2="390" />
                <line x1="320" y1="30" x2="320" y2="415" strokeDasharray="3 5" />
              </g>

              {/* Layer 04 — Cloud Firestore (Bottom foundation plate) */}
              <g
                onClick={() => setActiveId('cloud')}
                className="cursor-pointer transition-opacity duration-200"
              >
                <polygon
                  points="320,290 520,345 320,400 120,345"
                  strokeWidth="1.5"
                  className={`${plateFill('cloud')} ${plateStroke('cloud')} transition-colors duration-200`}
                />
                <polygon
                  points="120,345 320,400 320,414 120,359"
                  strokeWidth="1.25"
                  className={`${sideFill('cloud')} ${plateStroke('cloud')} transition-colors duration-200`}
                />
                <polygon
                  points="520,345 320,400 320,414 520,359"
                  strokeWidth="1.25"
                  className={`${sideFill('cloud')} ${plateStroke('cloud')} transition-colors duration-200`}
                />
                {/* Firestore collection bars */}
                <g
                  className={
                    offlineSim
                      ? 'stroke-slate-300 dark:stroke-slate-600'
                      : 'stroke-emerald-700 dark:stroke-emerald-400'
                  }
                  strokeWidth="1.5"
                  fill="none"
                >
                  <path d="M250,345 L320,326 L390,345 L320,364 Z" />
                  <path d="M276,345 L320,333 L364,345" />
                </g>
                <text x="530" y="352" className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]">
                  04 · Firestore
                </text>
              </g>

              {/* Connector 03 -> 04 */}
              <line
                x1="320"
                y1="264"
                x2="320"
                y2="326"
                strokeWidth="2"
                strokeDasharray={offlineSim ? '5 5' : undefined}
                className={
                  offlineSim
                    ? 'stroke-amber-500 dark:stroke-amber-400'
                    : 'stroke-emerald-600 dark:stroke-emerald-400'
                }
              />
              {offlineSim ? (
                <g>
                  <circle
                    cx="320"
                    cy="292"
                    r="11"
                    className="fill-amber-50 dark:fill-amber-950 stroke-amber-500 dark:stroke-amber-400"
                    strokeWidth="1.5"
                  />
                  <line x1="316" y1="288" x2="316" y2="296" className="stroke-amber-600 dark:stroke-amber-300" strokeWidth="2" strokeLinecap="round" />
                  <line x1="324" y1="288" x2="324" y2="296" className="stroke-amber-600 dark:stroke-amber-300" strokeWidth="2" strokeLinecap="round" />
                </g>
              ) : (
                <circle
                  cx="320"
                  cy="292"
                  r="6"
                  className="fill-emerald-600 dark:fill-emerald-400"
                />
              )}

              {/* Layer 03 — Sync Engine */}
              <g
                onClick={() => setActiveId('engine')}
                className="cursor-pointer transition-opacity duration-200"
              >
                <polygon
                  points="320,204 490,250 320,296 150,250"
                  strokeWidth="1.5"
                  className={`${plateFill('engine')} ${plateStroke('engine')} transition-colors duration-200`}
                />
                <polygon
                  points="150,250 320,296 320,308 150,262"
                  strokeWidth="1.25"
                  className={`${sideFill('engine')} ${plateStroke('engine')} transition-colors duration-200`}
                />
                <polygon
                  points="490,250 320,296 320,308 490,262"
                  strokeWidth="1.25"
                  className={`${sideFill('engine')} ${plateStroke('engine')} transition-colors duration-200`}
                />
                <text x="275" y="254" className="fill-slate-700 dark:fill-slate-200 font-mono text-[10px]">
                  {offlineSim ? 'PAUSADO' : 'A SINCRONIZAR'}
                </text>
                <text x="502" y="256" className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]">
                  03 · Sync
                </text>
              </g>

              {/* Connector 02 -> 03 */}
              <line
                x1="320"
                y1="184"
                x2="320"
                y2="218"
                strokeWidth="2"
                className="stroke-emerald-600 dark:stroke-emerald-400"
              />

              {/* Layer 02 — Local Queue (IndexedDB) */}
              <g
                onClick={() => setActiveId('queue')}
                className="cursor-pointer transition-opacity duration-200"
              >
                <polygon
                  points="320,122 480,166 320,210 160,166"
                  strokeWidth="1.5"
                  className={`${plateFill('queue')} ${plateStroke('queue')} transition-colors duration-200`}
                />
                <polygon
                  points="160,166 320,210 320,222 160,178"
                  strokeWidth="1.25"
                  className={`${sideFill('queue')} ${plateStroke('queue')} transition-colors duration-200`}
                />
                <polygon
                  points="480,166 320,210 320,222 480,178"
                  strokeWidth="1.25"
                  className={`${sideFill('queue')} ${plateStroke('queue')} transition-colors duration-200`}
                />
                {/* Queued sale packet slots */}
                {[0, 1, 2].map((i) => {
                  const dx = (i - 1) * 34;
                  const fillClass = offlineSim
                    ? 'fill-amber-400/90 dark:fill-amber-400/80'
                    : 'fill-emerald-500/35 dark:fill-emerald-400/30';
                  return (
                    <polygon
                      key={i}
                      points={`${320 + dx},158 ${334 + dx},166 ${320 + dx},174 ${306 + dx},166`}
                      className={`${fillClass} stroke-slate-700/40 dark:stroke-slate-300/40 transition-colors duration-200`}
                      strokeWidth="1"
                    />
                  );
                })}
                <text x="492" y="172" className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]">
                  02 · IndexedDB
                </text>
              </g>

              {/* Connector 01 -> 02 */}
              <line
                x1="320"
                y1="98"
                x2="320"
                y2="132"
                strokeWidth="2"
                className="stroke-emerald-600 dark:stroke-emerald-400"
              />

              {/* Layer 01 — POS Terminal */}
              <g
                onClick={() => setActiveId('terminal')}
                className="cursor-pointer transition-opacity duration-200"
              >
                <polygon
                  points="320,38 465,78 320,118 175,78"
                  strokeWidth="1.5"
                  className={`${plateFill('terminal')} ${plateStroke('terminal')} transition-colors duration-200`}
                />
                <polygon
                  points="175,78 320,118 320,130 175,90"
                  strokeWidth="1.25"
                  className={`${sideFill('terminal')} ${plateStroke('terminal')} transition-colors duration-200`}
                />
                <polygon
                  points="465,78 320,118 320,130 465,90"
                  strokeWidth="1.25"
                  className={`${sideFill('terminal')} ${plateStroke('terminal')} transition-colors duration-200`}
                />
                <text x="276" y="82" className="fill-slate-800 dark:fill-slate-100 font-mono text-[10px] font-semibold">
                  op_client_id
                </text>
                <text x="478" y="84" className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]">
                  01 · Terminal
                </text>
              </g>

              {/* Legend */}
              <text x="24" y="424" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                {offlineSim
                  ? 'Estado: 3 vendas retidas com segurança no dispositivo (0 perdidas).'
                  : 'Estado: fila vazia — todas as vendas confirmadas na cloud.'}
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};
