import React, { useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowRight, Moon, ScanBarcode, ShieldCheck, Sun, WifiOff } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { DEFAULT_PLANS, SECTORS, formatMoney } from '../lib/constants';
import { OfflineSyncDiagram } from './OfflineSyncDiagram';
import { PWAInstallButton } from './PWAInstallButton';

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface AuthScreenProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const SCRUB_STATEMENT =
  'Concebido para o balcão real em Moçambique: funciona quando a rede cai, acompanha o crescimento entre filiais e mantém cada venda auditável do primeiro clique ao fecho de caixa.';

export const AuthScreen: React.FC<AuthScreenProps> = ({ theme, onToggleTheme }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pinSectionRef = useRef<HTMLElement>(null);
  const pinLeftRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const markFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const handleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao iniciar sessão.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(
          'Não foi possível iniciar sessão com a conta Google. Verifique se as janelas pop-up estão permitidas e tente novamente.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Coordinated single-moment hero entrance
        gsap.from('.hero-stagger', {
          y: 22,
          opacity: 0,
          duration: 0.78,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });

        // Subtle continuous ambient settle on hero backdrop image
        gsap.fromTo(
          '.hero-bg-img',
          { scale: 1.07 },
          {
            scale: 1.0,
            duration: 1.4,
            ease: 'power2.out',
            clearProps: 'transform',
          },
        );

        // Scrubbing editorial text reveal (words transition from 0.22 -> 1.0 opacity)
        const words = gsap.utils.toArray<HTMLElement>('.scrub-word');
        if (words.length > 0) {
          gsap.fromTo(
            words,
            { opacity: 0.2 },
            {
              opacity: 1,
              stagger: 0.05,
              ease: 'none',
              scrollTrigger: {
                trigger: '.scrub-statement-wrap',
                start: 'top 82%',
                end: 'bottom 45%',
                scrub: 0.6,
              },
            },
          );
        }

        // Scroll image scale reveal (0.93 -> 1.0, compositor-only)
        gsap.utils.toArray<HTMLElement>('.scroll-scale-card').forEach((card) => {
          gsap.fromTo(
            card,
            { scale: 0.94, opacity: 0.78 },
            {
              scale: 1,
              opacity: 1,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: card,
                start: 'top 88%',
                end: 'top 42%',
                scrub: 0.5,
              },
            },
          );
        });
      });

      // Desktop-only scroll pinning (respects reduced motion)
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        if (pinSectionRef.current && pinLeftRef.current) {
          ScrollTrigger.create({
            trigger: pinSectionRef.current,
            start: 'top 96px',
            end: 'bottom bottom',
            pin: pinLeftRef.current,
            pinSpacing: false,
          });
        }
      });

      return () => mm.revert();
    },
    { scope: containerRef },
  );

  const sectorNames = SECTORS.map((s) => s.label);
  const scrubWords = SCRUB_STATEMENT.split(' ');

  return (
    <div
      ref={containerRef}
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Top Bar — Strict 3-zone contract */}
      <header className="sticky top-0 z-40 h-16 w-full bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          <a
            href="#topo"
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            POS UNIVERSAL
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#plataforma"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Plataforma
            </a>
            <a
              href="#operacao"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Operação
            </a>
            <a
              href="#setores"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Setores
            </a>
            <a
              href="#planos"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Planos
            </a>
          </nav>

          <button
            onClick={() => void handleLogin()}
            disabled={loading}
            className="press-scale inline-flex items-center justify-center px-5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading ? 'A entrar...' : 'Entrar'}
          </button>
        </div>
      </header>

      <main id="topo" className="w-full max-w-full overflow-x-hidden">
        {/* ATTENTION — Cinematic Center Hero */}
        <section className="relative w-full min-h-[calc(100dvh-4rem)] max-h-[920px] flex items-center justify-center overflow-hidden bg-slate-950">
          {!failedImages.hero ? (
            <img
              src="/src/assets/images/pos_hero_retail_1798531336662.jpg"
              alt="Balcão moderno equipado com terminal de ponto de venda"
              referrerPolicy="no-referrer"
              onError={() => markFailed('hero')}
              className="hero-bg-img absolute inset-0 w-full h-full object-cover opacity-55 contrast-110"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950" />
          )}

          {/* Dark radial contrast wash ensuring >= 4.5:1 text legibility */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(2,6,23,0.72)_0%,rgba(2,6,23,0.88)_65%,rgba(2,6,23,0.96)_100%)]"
          />

          <div className="relative z-10 w-full max-w-5xl mx-auto px-6 py-24 text-center">
            <h1 className="hero-stagger font-display font-extrabold tracking-tight text-white [text-wrap:balance] text-[clamp(2.45rem,5.2vw,4.75rem)] leading-[1.06]">
              Vendas, caixa e stock num só sistema comercial.
            </h1>

            <p className="hero-stagger mt-6 mx-auto max-w-2xl text-base sm:text-lg leading-relaxed text-slate-200/95">
              Plataforma multiempresa e multissetorial construída em Moçambique, com scanner por câmara, fila offline em IndexedDB e gestão de múltiplas filiais no telemóvel, tablet ou computador.
            </p>

            <div className="hero-stagger mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                onClick={() => void handleLogin()}
                disabled={loading}
                className="press-scale w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg bg-emerald-500 text-slate-950 text-sm font-bold hover:bg-emerald-400 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loading ? 'A iniciar sessão...' : 'Entrar com Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#plataforma"
                className="press-scale w-full sm:w-auto inline-flex items-center justify-center px-7 py-3.5 rounded-lg border border-white/25 bg-white/10 backdrop-blur-sm text-white text-sm font-semibold hover:bg-white/15 whitespace-nowrap shrink-0"
              >
                Explorar plataforma
              </a>
            </div>

            {error && (
              <div className="hero-stagger mt-6 mx-auto max-w-lg rounded-lg border border-red-400/40 bg-red-950/75 px-4 py-3 text-sm text-red-100">
                {error}
              </div>
            )}
          </div>
        </section>

        {/* Infinite Sector Marquee */}
        <section
          id="setores"
          aria-label="Setores comerciais suportados"
          className="w-full border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 py-5 overflow-hidden"
        >
          <div className="flex w-max animate-sector-marquee">
            {[...sectorNames, ...sectorNames].map((label, idx) => (
              <span
                key={`${label}-${idx}`}
                className="inline-flex items-center text-sm font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap px-6"
              >
                <span>{label}</span>
                <span aria-hidden="true" className="ml-12 text-slate-300 dark:text-slate-700">
                  ·
                </span>
              </span>
            ))}
          </div>
        </section>

        {/* Editorial Scrub Statement */}
        <section className="scrub-statement-wrap w-full max-w-5xl mx-auto px-6 py-24 md:py-36">
          <p className="font-display text-2xl sm:text-4xl lg:text-[2.65rem] font-semibold leading-[1.22] tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            {scrubWords.map((word, idx) => (
              <span key={`${word}-${idx}`} className="scrub-word inline-block mr-[0.26em]">
                {word}
              </span>
            ))}
          </p>
        </section>

        {/* INTEREST — Gapless Bento Grid (2+1, 1+2 = 6/6 cells) */}
        <section id="plataforma" className="w-full max-w-7xl mx-auto px-6 pb-24 md:pb-36">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Tudo o que o balcão exige sem ruído visual.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
              Cada módulo foi desenhado para operar com rapidez em lojas reais, sem botões decorativos nem fluxos escondidos.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 grid-flow-dense gap-5">
            {/* Row 1, Slot A (2 cols) — Camera Scanner */}
            <article className="scroll-scale-card group md:col-span-2 relative min-h-[340px] sm:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 flex items-end">
              {!failedImages.scanner ? (
                <img
                  src="/src/assets/images/pos_mobile_scan_1798531337653.jpg"
                  alt="Leitura de código de barras através da câmara do telemóvel"
                  referrerPolicy="no-referrer"
                  onError={() => markFailed('scanner')}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 opacity-90"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-950" />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-transparent"
              />
              <div className="relative z-10 p-7 sm:p-9 max-w-xl text-white">
                <ScanBarcode className="w-5 h-5 text-emerald-400 mb-3" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold tracking-tight">
                  Scanner por câmara e leitor USB
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">
                  Lê códigos EAN-13, EAN-8, UPC-A, Code 128 e QR Code diretamente no browser, com pesquisa imediata por SKU ou nome caso prefira digitar.
                </p>
              </div>
            </article>

            {/* Row 1, Slot B (1 col) — Offline Queue */}
            <article className="scroll-scale-card md:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-900 text-slate-50 p-7 sm:p-8 flex flex-col justify-between min-h-[340px] sm:min-h-[380px]">
              <div>
                <WifiOff className="w-5 h-5 text-emerald-400 mb-4" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold tracking-tight">
                  Continuidade offline
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Quando a internet falha, cada venda fica gravada em fila local no dispositivo (IndexedDB) com identificador único para evitar duplicações ao sincronizar.
                </p>
              </div>
              <div className="pt-6 border-t border-slate-800">
                <p className="font-mono text-2xl font-semibold tabular-nums text-emerald-400">
                  PWA instalável
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Funciona em Android, iOS e computador com catálogo em cache local.
                </p>
              </div>
            </article>

            {/* Row 2, Slot C (1 col) — Mozambique Payments & Fiscal */}
            <article className="scroll-scale-card md:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 flex flex-col justify-between min-h-[340px] sm:min-h-[380px]">
              <div>
                <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mb-4" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  Preparado para Moçambique
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Suporta Metical (MZN) e outras moedas. Liquidação imediata em dinheiro, cartão TPA, transferência ou crédito de cliente.
                </p>
              </div>
              <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">M-Pesa, e-Mola e mKesh</strong>{' '}
                  — adaptadores prontos, pendentes de credenciais comerciais.
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">Módulo fiscal AT</strong>{' '}
                  — desacoplado das vendas e marcado como pendente de validação formal.
                </p>
              </div>
            </article>

            {/* Row 2, Slot D (2 cols) — Warehouse & Multi-branch */}
            <article className="scroll-scale-card group md:col-span-2 relative min-h-[340px] sm:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 flex items-end">
              {!failedImages.warehouse ? (
                <img
                  src="/src/assets/images/pos_warehouse_inventory_1798533024294.jpg"
                  alt="Armazém organizado com terminal de controlo de stock"
                  referrerPolicy="no-referrer"
                  onError={() => markFailed('warehouse')}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 opacity-90"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-950" />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/42 to-transparent"
              />
              <div className="relative z-10 p-7 sm:p-9 max-w-xl text-white">
                <h3 className="font-display text-2xl font-bold tracking-tight">
                  Stock, compras e caixa auditáveis
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">
                  Cada venda, devolução, ficha técnica ou receção de encomenda gera movimento registado e mantém o saldo esperado do turno de caixa sempre atualizado.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* Technical Isometric Offline-First Diagram */}
        <OfflineSyncDiagram />

        {/* DESIRE — Pinned Editorial Split */}
        <section
          id="operacao"
          ref={pinSectionRef}
          className="w-full border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 py-24 md:py-36"
        >
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div ref={pinLeftRef} className="lg:col-span-5">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
                Um núcleo único que se adapta ao ritmo de cada setor.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400">
                Ao criar o estabelecimento escolhe o ramo de atividade e o sistema ativa apenas os módulos necessários. Pode ajustar unidades, permissões e filiais a qualquer momento.
              </p>
              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-6">
                <div>
                  <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                    {SECTORS.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Setores pré-configurados
                  </p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                    9
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Perfis de equipa e permissão
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-12">
              <article className="scroll-scale-card group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900 img-outline">
                  {!failedImages.cafe ? (
                    <img
                      src="/src/assets/images/pos_cafe_hospitality_1798533024940.jpg"
                      alt="Balcão de café moderno com terminal POS"
                      referrerPolicy="no-referrer"
                      onError={() => markFailed('cafe')}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
                  )}
                </div>
                <div className="p-7 sm:p-8">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    01. Restauração, bares e cafés
                  </p>
                  <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                    Mesas, comandas e abate por ficha técnica
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    Acompanhe pedidos em aberto, suspenda vendas sem perder o carrinho e desconte ingredientes automaticamente a cada prato registado.
                  </p>
                </div>
              </article>

              <article className="scroll-scale-card group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900 img-outline">
                  {!failedImages.boutique ? (
                    <img
                      src="/src/assets/images/pos_boutique_checkout_1798533024261.jpg"
                      alt="Balcão minimalista de boutique com leitor de pagamento"
                      referrerPolicy="no-referrer"
                      onError={() => markFailed('boutique')}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
                  )}
                </div>
                <div className="p-7 sm:p-8">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    02. Retalho, boutiques e serviços
                  </p>
                  <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                    Catálogo versátil com variantes, clientes e fidelização
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    Gerencie produtos físicos, serviços, agendamentos, orçamentos ou ordens de trabalho com histórico de compras e saldo de crédito por cliente.
                  </p>
                </div>
              </article>

              <article className="scroll-scale-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-7 sm:p-9">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  03. Multiempresa e auditoria
                </p>
                <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                  Isolamento rigoroso por estabelecimento
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Cada empresa opera sobre os seus próprios dados protegidos por regras de acesso autenticadas. Fechos de caixa, devoluções e alterações de catálogo ficam gravados em registo de auditoria.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* PLANS — Concrete limits from DEFAULT_PLANS */}
        <section id="planos" className="w-full max-w-7xl mx-auto px-6 py-24 md:py-36">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Planos transparentes para cada fase do negócio.
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Valores de referência em Metical moçambicano. Todos os novos estabelecimentos iniciam em período experimental.
            </p>
          </div>

          <div className="pos-kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {DEFAULT_PLANS.map((plan) => {
              const highlighted = plan.code === 'professional';
              return (
                <div
                  key={plan.id}
                  className={`p-6 sm:p-7 flex flex-col justify-between ${
                    highlighted ? '!bg-slate-900 text-white dark:!bg-slate-800/90' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold">{plan.name}</h3>
                      {highlighted && (
                        <span className="text-[11px] font-medium text-emerald-400">Mais usado</span>
                      )}
                    </div>
                    <p
                      className={`mt-4 font-mono text-2xl font-bold tabular-nums ${
                        highlighted ? 'text-white' : 'text-slate-900 dark:text-slate-50'
                      }`}
                    >
                      {formatMoney(plan.monthlyPriceMzn, 'MZN')}
                    </p>
                    <p
                      className={`text-xs ${
                        highlighted ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      por mês
                    </p>

                    <div
                      className={`mt-5 pt-5 border-t text-xs space-y-1.5 font-mono tabular-nums ${
                        highlighted
                          ? 'border-slate-700 text-slate-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <p>Filiais: {plan.maxBranches}</p>
                      <p>Terminais: {plan.maxTerminals}</p>
                      <p>Utilizadores: {plan.maxUsers}</p>
                    </div>

                    <ul
                      className={`mt-5 space-y-2 text-xs leading-relaxed ${
                        highlighted ? 'text-slate-200' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {plan.features.map((feat) => (
                        <li key={feat}>{feat}</li>
                      ))}
                    </ul>
                  </div>

                  <button
                    onClick={() => void handleLogin()}
                    disabled={loading}
                    className={`press-scale mt-8 w-full py-2.5 px-4 rounded-lg text-xs font-semibold whitespace-nowrap ${
                      highlighted
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200'
                    }`}
                  >
                    Começar com {plan.name}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ACTION — High-contrast Closing CTA */}
        <section className="w-full bg-slate-950 text-white py-24 md:py-32 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="font-display font-extrabold tracking-tight [text-wrap:balance] text-[clamp(2rem,4.5vw,3.6rem)] leading-[1.08]">
              Abra o seu estabelecimento em poucos minutos.
            </h2>
            <p className="mt-5 mx-auto max-w-xl text-base leading-relaxed text-slate-300">
              Inicie sessão com Google, escolha o setor comercial e registe a primeira venda ainda hoje — com ou sem ligação permanente à internet.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                onClick={() => void handleLogin()}
                disabled={loading}
                className="press-scale w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-lg bg-emerald-500 text-slate-950 text-sm font-bold hover:bg-emerald-400 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loading ? 'A entrar...' : 'Entrar com Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-6 py-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              POS UNIVERSAL
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Moçambique · Plataforma comercial multiempresa e offline-first
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-400">
            <a href="#plataforma" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Plataforma
            </a>
            <a href="#operacao" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Operação
            </a>
            <a href="#planos" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Planos
            </a>
            <button
              onClick={onToggleTheme}
              aria-label="Alternar tema"
              className="press-scale inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
