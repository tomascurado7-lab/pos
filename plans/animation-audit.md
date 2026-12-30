# Auditoria de Animações — POS UNIVERSAL

## 1. Reconhecimento da superfície de movimento

- **Stack**: React 19, Vite 8, Tailwind CSS v4, GSAP (`gsap` + `@gsap/react` + `ScrollTrigger`), CSS `@keyframes`.
- **Onde vive o movimento**:
  - Tokens e keyframes globais em `src/index.css` (`--ease-out-expo`, `--ease-snappy`, `--duration-fast`, `--duration-normal`, `--duration-modal`).
  - Landing comercial pré-login (`src/components/AuthScreen.tsx`) com GSAP + `ScrollTrigger` protegidos por `gsap.matchMedia()`.
  - Transições operacionais leves em `src/App.tsx`, `src/components/views/PosView.tsx`, `src/components/views/DashboardView.tsx`, `src/components/OnboardingWizard.tsx` e `src/components/PWAInstallButton.tsx`.
- **Personalidade**: Duas velocidades intencionais — **Operacional / precisa** dentro do POS e painel (zero atraso nas vendas, curvas `ease-out` rápidas de 140–240ms) e **Editorial / cinematográfica** na landing comercial.
- **Mapa de frequência**:
  - *Alta frequência (100+/dia)*: seleção de produtos no POS, ajuste de quantidade no carrinho, pesquisa e leitura de código de barras. Regra: resposta imediata (`<= 140ms`, apenas `transform`/`opacity`/`color`, sem entradas escalonadas).
  - *Média frequência*: troca de vista na barra lateral, modais de pagamento/vendas suspensas, gavetas móveis, avisos de sincronização.
  - *Baixa frequência*: landing comercial pré-login e assistente de onboarding (3 passos).

## 2. Achados avaliados e estado

| # | Severidade | Categoria | Local | Diagnóstico | Ação / Plano |
|---|---|---|---|---|---|
| 1 | HIGH | Propósito e fluidez | `src/components/views/PosView.tsx` | Modais de pagamento, vendas suspensas e gaveta do carrinho surgiam sem transição, causando corte visual brusco. | Aplicado: `animate-backdrop-in` (180ms), `animate-modal-in` (`scale(0.97) translateY(8px)` em 240ms `ease-out-expo`), `animate-drawer-right` (260ms). |
| 2 | HIGH | Acessibilidade | `src/components/AuthScreen.tsx` | Efeitos de scroll, pinning e marquee precisam respeitar utilizadores com redução de movimento ativa. | Aplicado: `gsap.matchMedia()` com `(prefers-reduced-motion: no-preference)` + regra CSS global `@media (prefers-reduced-motion: reduce)` que colapsa o marquee e durações. |
| 3 | MEDIUM | Coesão e tokens | `src/index.css` | Não existiam tokens centralizados de easing e duração, levando a transições inconsistentes. | Aplicado: definidos `--ease-out-expo`, `--ease-snappy`, `--duration-fast`, `--duration-normal`, `--duration-modal` e utilitário `.press-scale`. |
| 4 | MEDIUM | Física e origem | `src/App.tsx` | Gaveta lateral móvel abria de forma instantânea sem orientação espacial. | Aplicado: `animate-drawer-left` vindo de `translateX(-100%)` com backdrop suave. |
| 5 | MEDIUM | Feedback tátil | `src/components/views/PosView.tsx` / `DashboardView.tsx` | Cartões de produto e botões principais careciam de resposta imediata ao toque. | Aplicado: `.press-scale` (`scale(0.975)` em 140ms apenas em `:active`). |
| 6 | LOW | Polimento | `src/components/OnboardingWizard.tsx` | Troca entre passos 1–3 não tinha transição leve para orientar a progressão. | Aplicado: `animate-view-in` (`opacity` + `translateY(4px)` em 180ms). |

## 3. Oportunidades futuras (opcionais)

1. **Modal de scanner (`BarcodeScannerModal.tsx`)**: aplicar `animate-backdrop-in` e `animate-modal-in` para alinhar com os restantes modais do terminal.
2. **Modais das restantes vistas (`ProductsView`, `SalesView`, `CashRegisterView`)**: reutilizar as mesmas classes `animate-backdrop-in` e `animate-modal-in` em vez de aparição seca.
3. **Confirmação de venda registada**: pequeno feedback visual discreto no cabeçalho do carrinho ao adicionar item via scanner ou Enter.
4. **Saída suave de modais/gavetas**: se no futuro pretender animar o fecho (não apenas a entrada), introduzir um estado transitório de 160ms ou migrar modais críticos para uma primitiva acessível com suporte a exit.

## 4. Lista de verificação de sensação (feel-check)

- Testar a landing em desktop (`>= 1024px`) e mobile (`390px`) confirmando pinning sem sobreposição e ausência de scroll horizontal.
- Ativar *Prefers Reduced Motion* no sistema e confirmar que a página fica totalmente legível com `opacity: 1`, `scale: 1` e marquee estático.
- No POS, clicar rapidamente 5× seguidas num produto e confirmar resposta instantânea sem sensação de atraso.
