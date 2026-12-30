# POS UNIVERSAL — Sistema de Design

Documento de referência visual, tipográfico, de contraste e de ergonomia móvel para a plataforma comercial **POS UNIVERSAL**.

## 1. Direção Visual & Regra 60-30-10

- **Modo claro (padrão operacional):**
  - 60% Fundo principal: `#f8fafc` (`slate-50`) e `#ffffff` (`white`)
  - 30% Estrutura, cartões e bordas: `#e2e8f0` (`slate-200`), `#cbd5e1` (`slate-300`), texto secundário `#475569` (`slate-600`) / `#64748b` (`slate-500`)
  - 10% Ação primária e confirmação: `#047857` (`emerald-700`, `--accent-emerald`) e `#0f172a` (`slate-900`) para ações neutras de alto destaque
- **Modo escuro:**
  - 60% Fundo principal: `#020617` (`slate-950`) e `#0f172a` (`slate-900`)
  - 30% Estrutura e divisórias: `#1e293b` (`slate-800`), `#334155` (`slate-700`), texto secundário `#94a3b8` (`slate-400`)
  - 10% Destaque operacional: `#10b981` (`emerald-500`, `--accent-emerald`) e `#f8fafc` (`slate-50`) para controlos ativos

## 2. Contrastes Verificados (WCAG AA/AAA)

| Combinação | Modo | Uso | Contraste aprox. |
| --- | --- | --- | --- |
| `#0f172a` sobre `#f8fafc` | Claro | Títulos e texto principal | ~17.1:1 (AAA) |
| `#475569` sobre `#ffffff` | Claro | Texto secundário / descrições | ~7.5:1 (AAA) |
| `#64748b` sobre `#f8fafc` | Claro | Rótulos auxiliares / metadados | ~4.6:1 (AA) |
| `#ffffff` sobre `#047857` | Claro | Botões primários esmeralda | ~5.4:1 (AA) |
| `#f8fafc` sobre `#020617` | Escuro | Títulos e texto principal | ~19.0:1 (AAA) |
| `#cbd5e1` sobre `#0f172a` | Escuro | Texto de corpo em cartões | ~12.4:1 (AAA) |
| `#020617` sobre `#10b981` | Escuro | Texto em botão primário esmeralda | ~7.8:1 (AAA) |
| `#78350f` sobre `#fffbeb` | Claro | Avisos offline / caixa fechada | ~8.5:1 (AAA) |

## 3. Tipografia

- **Display / Títulos:** `Plus Jakarta Sans` (`--font-display`, pesos 600–800, `text-wrap: balance`)
- **Interface / Corpo:** `DM Sans` (`--font-sans`)
- **Valores monetários, códigos, stock e IDs:** `JetBrains Mono` (`--font-mono`, sempre com `tabular-nums`)
- **Escala móvel de formulários:** abaixo de `768px`, `input`, `select` e `textarea` aplicam `font-size: max(16px, 1em)` para impedir zoom automático no iOS Safari.

## 4. Raios, Sombras e Imagens

- **Cartões e painéis principais:** `rounded-xl` (`12px`) ou `rounded-2xl` (`16px` na landing page) com borda `1px` sutil (`slate-200` / `slate-800`).
- **Controlos internos e botões:** `rounded-lg` (`8px`) ou `rounded-md` (`6px`).
- **Contornos de imagem:** classe `.img-outline` (`1px solid oklch(0 0 0 / 0.1)` no claro; `oklch(1 0 0 / 0.1)` no escuro, `outline-offset: -1px`) para separar fotografias de fundos claros ou escuros.
- **Sombras:** reservadas para camadas elevadas (modais, gavetas móveis e botão flutuante do carrinho).

## 5. Movimento & Acessibilidade

- **Tokens de easing:**
  - `--ease-out-expo`: `cubic-bezier(0.16, 1, 0.3, 1)`
  - `--ease-snappy`: `cubic-bezier(0.2, 0, 0, 1)`
- **Durações:** `--duration-fast: 140ms`, `--duration-normal: 220ms`, `--duration-modal: 240ms`.
- **Primitivas compositor-only:** `.animate-modal-in`, `.animate-backdrop-in`, `.animate-drawer-left`, `.animate-drawer-right`, `.animate-banner-in`, `.animate-view-in`, `.press-scale`.
- **Preferência de movimento reduzido:** `@media (prefers-reduced-motion: reduce)` desativa transições, animações e o marquee; GSAP `ScrollTrigger` está protegido por `gsap.matchMedia()`.
- **Foco visível:** `outline: 2px solid` de alto contraste (`#0f172a` / `#f8fafc`) em todos os controlos focáveis.

## 6. Mobile & Layout

- **Altura dinâmica de viewport:** usar `min-h-dvh`, `h-dvh` e `calc(100dvh - ...)` em vez de `100vh`.
- **Contenção de scroll:** aplicar `.scroll-contain` (`overscroll-behavior: contain`) em modais, gavetas e navegação lateral.
- **Âncoras sob cabeçalho fixo:** `scroll-padding-block-start: 4.5rem` no elemento `html`.
- **Alvos táteis:** mínimo `40–44px` no mobile (botão de menu, fechar gavetas, controlos de quantidade no carrinho, passos do onboarding e botões de ação).
- **Safe areas:** botão flutuante do carrinho e `main` respeitam `env(safe-area-inset-bottom)`.
