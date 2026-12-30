# PRD — Plano de Testes, Auditoria de Bugs e QA para IA
## POS UNIVERSAL

- **Versão do documento:** 1.0
- **Data:** 30/12/2026
- **Aplicação alvo:** POS UNIVERSAL (SaaS multi-tenant, multi-filial, multi-setor, offline-first PWA para Moçambique e expansão global)
- **URL de desenvolvimento:** `https://ais-dev-uhkgo6gxl6wto2oaxk4tuu-388490504756.europe-west2.run.app`
- **URL partilhada:** `https://ais-pre-uhkgo6gxl6wto2oaxk4tuu-388490504756.europe-west2.run.app`
- **Database Firestore:** `ai-studio-fa37bb0a-40e2-469a-a2f2-ebabeb47ff06` (`europe-west2`)
- **Stack:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Express (`server.ts`) + Firebase Auth/Firestore + IndexedDB + Recharts + `@zxing/browser` + `vite-plugin-pwa`
- **Público-alvo deste documento:** Uma IA de testes (ou engenheiro de QA) encarregada de encontrar bugs funcionais, regressões, falhas de segurança, quebras de UI/UX, problemas de responsividade, inconsistências de dados e riscos de privacidade.

---

## 1. Missão da IA de Testes (Regras de Execução)

A IA que executar este PRD deve agir como um **QA Senior adversarial + Security Reviewer + UX Auditor**.

### Princípios obrigatórios
1. **Não inventar resultados:** distinguir claramente entre:
   - Testes executados em runtime / browser real (com evidência de passo a passo, rede e consola).
   - Testes automatizados executados por CLI (`npm run lint`, `npm run build`, `npm run test:payments`).
   - Falhas identificadas por inspeção estática de código (`file:line`).
2. **Procurar falhas reais, não apenas confirmar o caminho feliz:** testar entradas vazias, valores zero/negativos/extremos, textos longos, emails sem espaços, unicode/emoji/RTL, cliques duplos, perda de rede, sessão expirada e tentativas de acesso entre tenants.
3. **Nunca expor nem pedir credenciais sensíveis:** não registar API keys, tokens OAuth, palavras-passe ou PINs financeiros em logs, screenshots ou relatórios.
4. **Não alterar código sem autorização explícita** (fase de descoberta primeiro; relatar bugs antes de corrigir, salvo se o utilizador pedir correção imediata).

---

## 2. Mapa Arquitetural do Sistema

### 2.1. Shell e Entrada
- `src/App.tsx` — autenticação, carregamento de organização/filial, barra lateral colapsável (`w-60` ↔ `w-[68px]`), drawer mobile, alternância de tema claro/escuro, sincronização offline e **seletor `break-ui` apenas em dev** (`?data=real|demo|worst|empty|one|huge`).
- `src/components/AuthScreen.tsx` — landing page editorial + login/registo.
- `src/components/OnboardingWizard.tsx` — criação do primeiro estabelecimento e primeira filial.
- `src/components/ErrorBoundary.tsx` — contenção de erros React.
- `src/components/PWAInstallButton.tsx` — instalação PWA.
- `src/components/BarcodeScannerModal.tsx` — leitura de código de barras via câmara (`@zxing/browser`).
- `src/components/TablePagination.tsx` — paginação acessível (50 linhas/página).

### 2.2. Vistas Operacionais (`src/components/views/`)
| Vista (`AppView`) | Ficheiro | Função principal |
|---|---|---|
| `dashboard` | `DashboardView.tsx` | KPIs, gráfico 7 dias, alertas de stock baixo, top produtos, métricas do Hub de Pagamentos |
| `pos` | `PosView.tsx` | Catálogo, pesquisa/scanner, carrinho, descontos, checkout offline/online, vendas suspensas, pagamentos mistos |
| `sales` | `SalesView.tsx` | Histórico de vendas, filtro por estado, sincronização offline, recibo modal, devoluções, CSV |
| `cash` | `CashRegisterView.tsx` | Caixas, abertura/fecho de sessão, reforços/sangrias, diferença esperada vs contada |
| `products` | `ProductsView.tsx` | CRUD de produtos/serviços, categorias inline, receitas, scanner de código de barras, preview de imagem, CSV |
| `stock` | `StockView.tsx` | Ajustamentos e livro imutável de movimentos de stock |
| `purchases` | `PurchasesView.tsx` | Fornecedores e ordens de compra |
| `customers` | `CustomersView.tsx` + `GoogleContactsPanel.tsx` | CRM, fidelização, dívidas, integração Google Contacts (OAuth em memória) |
| `sector` | `SectorView.tsx` | Operações especializadas por setor |
| `finance` / `reports` | `FinanceReportsView.tsx` | Despesas, P&L simplificado, contas a receber/pagar, gráfico por operador, CSV |
| `fiscal` | `FiscalView.tsx` | Perfil fiscal e emissão de documentos (desacoplado da certificação AT) |
| `team` / `branches` / `devices` / `settings` | `AdminOpsViews.tsx` | Equipa/permissões, filiais, equipamentos, definições e auditoria |
| `integrations` | `PaymentHubView.tsx` | Hub BYO Payment Gateway (M-Pesa, e-Mola, mKesh, bancos) |
| `superadmin` | `SuperAdminView.tsx` | Gestão de planos e organizações (apenas `tomascurado7@gmail.com` verificado) |

### 2.3. Backend Express (`server.ts` + `server/payments/`)
- `GET /api/health`
- `GET /api/payments/providers`
- `POST /api/payments/webhooks/:provider` (verifica assinatura HMAC com `req.rawBody`)
- `GET /api/payments/orgs/:orgId/connections`
- `POST /api/payments/orgs/:orgId/connections`
- `POST /api/payments/orgs/:orgId/connections/:connectionId/rotate`
- `POST /api/payments/orgs/:orgId/connections/:connectionId/test`
- `DELETE /api/payments/orgs/:orgId/connections/:connectionId`
- `GET /api/payments/orgs/:orgId/intents`
- `POST /api/payments/orgs/:orgId/intents`
- `POST /api/payments/orgs/:orgId/intents/:intentId/query`
- `POST /api/payments/orgs/:orgId/intents/:intentId/confirm-manual`
- `GET /api/payments/orgs/:orgId/refunds`
- `POST /api/payments/orgs/:orgId/refunds`
- `GET /api/payments/orgs/:orgId/settlements`
- `POST /api/payments/orgs/:orgId/settlements`
- `GET /api/payments/orgs/:orgId/events`
- `GET /api/payments/orgs/:orgId/dashboard`
- `GET /api/payments/orgs/:orgId/reconciliation`
- `POST /api/payments/orgs/:orgId/reconciliation/run`

### 2.4. Dados e Persistência
- **Firestore (`firestore.rules`):** coleções globais `admins`, `users`, `plans`, e por tenant em `organizations/{orgId}/`: `members`, `branches`, `categories`, `products`, `cashRegisters`, `cashSessions`, `cashMovements`, `sales`, `stockMovements`, `suppliers`, `purchaseOrders`, `customers`, `expenses`, `fiscalDocuments`, `fiscalProfile`, `sectorRecords`, `devices`, `auditLogs`, `paymentConfigs`, além das coleções do hub (`payment_connections`, `payment_intents`, `payments`, `payment_events`, `sale_payment_allocations`, `payment_refunds`, `payment_settlements`, `payment_reconciliation_runs`, `payment_secrets`).
- **Offline (IndexedDB — `src/lib/offlineDb.ts`):** `product_cache`, `offline_sales`, `sync_log`.
- **Segredos de pagamento (`server/payments/vault.ts`):** nunca podem ser devolvidos ao frontend.
- **Google Contacts (`src/lib/googleContactsApi.ts`):** token OAuth apenas em memória (nunca persistido em `localStorage`/Firestore).

### 2.5. Ferramentas de Stress e Comandos CLI já existentes
- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)
- `npm run test:payments` (`tsx --test tests/payments.test.ts`)
- **Seletor `break-ui` (apenas em `import.meta.env.DEV`):** `src/dev/BreakUiToggle.tsx` + `src/dev/breakUiFixtures.ts` — ativar via barra inferior ou URL:
  - `?data=real` (dados reais do Firebase)
  - `?data=demo` (loja realista limpa)
  - `?data=worst` (nomes longos, emails sem quebra, 1 letra, campos vazios, vietnamita/árabe/cirílico/emoji, números extremos/negativos, imagem quebrada, payload HTML/script)
  - `?data=empty` (todas as listas a 0)
  - `?data=one` (todas as listas a 1 — testa pluralização)
  - `?data=huge` (1.000 produtos, 1.000 vendas, 250 clientes, 500 movimentos de stock, 200 logs)

---

## 3. Suite Completa de Testes (O Que a IA Deve Testar)

### Grupo A — Sanidade e Build (Automático)
- [ ] **TC-A01:** Executar `npm run lint` — deve retornar exit code `0` sem erros TypeScript.
- [ ] **TC-A02:** Executar `npm run build` — deve compilar o bundle `dist/` sem erros nem avisos críticos de imports.
- [ ] **TC-A03:** Executar `npm run test:payments` — todos os testes do módulo BYO Payment Gateway devem passar.
- [ ] **TC-A04:** Verificar `GET /api/health` — deve responder `200` com `{ "ok": true }`.
- [ ] **TC-A05:** Confirmar que `BreakUiToggle` e `breakUiFixtures` **não** aparecem em build de produção (`import.meta.env.DEV === false`).

### Grupo B — Autenticação, Onboarding e Controlo de Acesso
- [ ] **TC-B01:** Abrir o app sem sessão — validar landing page (`AuthScreen`), links, responsividade e ausência de erros na consola.
- [ ] **TC-B02:** Criar conta nova / iniciar sessão — confirmar encaminhamento para `OnboardingWizard` quando não existir organização ativa.
- [ ] **TC-B03:** Concluir onboarding — confirmar criação da organização + primeira filial + transição para `pos`.
- [ ] **TC-B04:** Recarregar página após login — sessão e tema (`light`/`dark`) e estado da sidebar recolhida (`pos_sidebar_collapsed`) devem persistir.
- [ ] **TC-B05:** Terminar sessão — confirmar limpeza de estado na UI e redirecionamento para `AuthScreen`.
- [ ] **TC-B06:** Tentar aceder ao separador `Super Admin` com utilizador normal — não deve aparecer no menu nem renderizar.
- [ ] **TC-B07:** Organização com `subscriptionStatus === 'suspended'` — confirmar banner de aviso em todas as vistas exceto `superadmin`.

### Grupo C — Segurança, Multi-Tenancy e Privacidade
- [ ] **TC-C01 (Isolamento de tenant):** Auditar `firestore.rules` e endpoints `/api/payments/orgs/:orgId/*` — um utilizador da Org A **não** pode ler/escrever documentos da Org B.
- [ ] **TC-C02 (Segredos de pagamento):** Verificar `GET /api/payments/orgs/:orgId/connections` e `firestore.rules` para `payment_secrets` — nenhuma `apiKey`, `clientSecret`, `privateKey` ou token pode ser devolvida ao cliente ou lida diretamente pelo browser.
- [ ] **TC-C03 (URLs arbitrárias / SSRF):** Tentar enviar um endpoint customizado arbitrário na criação de conexão de pagamento — backend deve rejeitar e usar apenas URLs oficiais aprovadas pelo conector.
- [ ] **TC-C04 (Webhooks):** Enviar `POST /api/payments/webhooks/:provider` com assinatura HMAC inválida ou em falta — deve rejeitar com `401`/`403` e não alterar estado de pagamento.
- [ ] **TC-C05 (Idempotência de webhook/venda):** Repetir o mesmo webhook ou o mesmo `clientOperationId` — não deve duplicar pagamento, venda ou débito de stock.
- [ ] **TC-C06 (Sem PIN/password de carteira):** Confirmar que nenhum formulário de pagamento pede PIN financeiro ou palavra-passe pessoal M-Pesa/e-Mola/mKesh.
- [ ] **TC-C07 (XSS / HTML injection):** Em `?data=worst`, confirmar que `Açúcar & Mel <b>Orgânico</b> <script>alert(1)</script>` renderiza como texto literal em todas as vistas, modais e recibos (procurar qualquer `dangerouslySetInnerHTML`, `innerHTML` ou interpolação insegura em URLs `javascript:`).
- [ ] **TC-C08 (CSV Formula Injection):** Testar exportação CSV (`SalesView`, `StockView`, `ProductsView`, `FinanceReportsView`, `FiscalView`) quando um nome começa com `=`, `+`, `-` ou `@` — reportar se o `downloadCsv` sanitiza ou deixa vulnerável ao Excel/Calc.
- [ ] **TC-C09 (Google Contacts OAuth):** Confirmar que o token OAuth **nunca** é gravado em `localStorage`, `sessionStorage`, IndexedDB ou Firestore, e que ações de escrita/exportação pedem confirmação explícita (`ConfirmGoogleActionModal`).
- [ ] **TC-C10 (Política de Privacidade e LGPD/Proteção de Dados):** Verificar se existe acesso público a Política de Privacidade/Termos no `AuthScreen`/Definições, consentimento de marketing nos clientes (`consentMarketing`), e se os placeholders `[DATA]`, `[NOME LEGAL DA EMPRESA]`, etc. ainda estão pendentes de preenchimento caso a política já esteja publicada.

### Grupo D — Fluxos Críticos do POS (End-to-End)
- [ ] **TC-D01 (Caixa):** Tentar vender sem sessão de caixa aberta (se aplicável) → validar prompt para abrir caixa → abrir caixa com fundo inicial → validar estado `open`.
- [ ] **TC-D02 (Produtos + Scanner):** Criar produto com nome, descrição, URL de imagem válida/inválida, código de barras, SKU, categoria, unidade, custo e preço de venda. Verificar cálculo automático da margem, alerta de erro inline em campos obrigatórios e fallback de imagem (`onError`).
- [ ] **TC-D03 (Catálogo e Carrinho POS):** Pesquisar por nome/SKU/código de barras, filtrar por categoria, adicionar produto físico e serviço, aumentar/diminuir quantidade (incluindo decimais para `kg`), tentar ultrapassar stock quando `allowNegativeStock === false`.
- [ ] **TC-D04 (Desconto máximo):** Tentar aplicar desconto superior a `maxCashierDiscountPct` da organização — deve ser limitado corretamente.
- [ ] **TC-D05 (Venda suspensa):** Suspender venda com itens e notas → abrir modal «Vendas suspensas» → recuperar → confirmar itens e notas restaurados.
- [ ] **TC-D06 (Pagamento misto / parcial / crédito):** Testar pagamento dividido (ex.: Dinheiro + M-Pesa), troco, venda parcial e venda a crédito com cliente selecionado; verificar `paidTotal` e `balanceDue`.
- [ ] **TC-D07 (Recibo e devolução):** Abrir recibo em `SalesView` → testar impressão (`no-print` esconde shell/toggle) → efetuar devolução → confirmar atualização de estado e reposição de stock.
- [ ] **TC-D08 (Fecho de caixa):** Registar entrada (`in`) e saída (`out`) na sessão → fechar caixa com valor contado diferente do esperado → confirmar cálculo de `difference` e obrigatoriedade/exibição do motivo.
- [ ] **TC-D09 (Compras e Stock):** Registar fornecedor, ordem de compra e ajustamento de stock (`loss`, `damage`, `inventory`, `adjustment`) → confirmar livro imutável em `StockView`.
- [ ] **TC-D10 (Clientes e Google Contacts):** Criar cliente, testar pesquisa por nome/telefone/NUIT, mudar para separador `Google Contactos` e verificar fluxo desconectado/erro de auth amigável.
- [ ] **TC-D11 (Fiscal AT):** Configurar perfil fiscal (`geral`, `simplificado`, `isento`), emitir documento fiscal a partir de venda e validar cálculo exato de subtotal + IVA + total.
- [ ] **TC-D12 (Financeiro e Relatórios):** Criar despesa paga e pendente → validar separação entre CMV, lucro bruto, resultado operacional, contas a receber e contas a pagar; testar exportação CSV.
- [ ] **TC-D13 (BYO Payment Hub):** Testar conexão, criação de intent, consulta, confirmação manual, reembolso parcial/total, liquidação e execução de reconciliação (confirmando que dinheiro físico em gaveta permanece separado de digital/banco).

### Grupo E — Offline-First e Sincronização PWA
- [ ] **TC-E01:** Com rede ativa, carregar produtos → verificar população de `product_cache` no IndexedDB.
- [ ] **TC-E02:** Simular modo offline (DevTools → Offline) → confirmar indicador `Offline` no header → concluir uma venda no POS → confirmar gravação em `offline_sales` e aviso no `DashboardView`.
- [ ] **TC-E03:** Restabelecer ligação → confirmar sincronização automática sem duplicar a venda no Firestore e limpeza da fila local.
- [ ] **TC-E04:** Simular falha parcial na sincronização (ex.: erro de rede ou conflito de stock) — verificar se o erro é visível e a venda não se perde silenciosamente.
- [ ] **TC-E05:** Validar que o service worker / PWA não causa erro de WebSocket/HMR em dev (`SendBeforeConnectError`).

### Grupo F — Stress de Dados (`break-ui`)
Executar em todas as vistas com os 5 modos:
- [ ] **TC-F01 (`?data=empty`):** Todas as listas mostram estado vazio claro, sem `NaN`, `undefined`, ecrã em branco ou crash.
- [ ] **TC-F02 (`?data=one`):** Verificar pluralização correta em `pt-MZ` (`1 cliente`, `1 registo`, `1 utilizador`, `1 filial`, `1 item`, `1 transação válida`, `Existe 1 venda`).
- [ ] **TC-F03 (`?data=worst`):** Verificar em `ProductsView`, `PosView`, `SalesView`, `CustomersView`, `AdminOpsViews`, `DashboardView`, `FinanceReportsView`, `SectorView`:
  - Sem overflow horizontal da página inteira (`document.documentElement.scrollWidth <= window.innerWidth`).
  - Emails/SKUs/recibos longos não empurram botões de ação para fora do ecrã.
  - Eixo Y dos gráficos em milhões não corta rótulos.
  - Valores monetários em cartões KPI pequenos não transbordam.
  - `salePrice: 0` mostra margem `'—'` (e não `0%`).
  - Acentos altos (vietnamita), árabe (RTL), cirílico e emoji não ficam cortados.
  - Campos opcionais em falta não geram separadores pendentes (`· ` ou `— · Sem NUIT`).
  - Imagem quebrada aciona fallback visual sem ícone partido do browser.
  - Valores truncados têm atributo `title` acessível.
- [ ] **TC-F04 (`?data=huge` — 1.000 linhas):** Testar tempo de abertura, pesquisa, troca de categoria e paginação em `ProductsView`, `PosView` («Mostrar mais»), `SalesView`, `CustomersView`, `StockView` e `SettingsView` (auditoria). Verificar se filtrar na página 10 volta ou limita corretamente ao intervalo válido sem ecrã vazio!
- [ ] **TC-F05 (Persistência de filtro + paginação):** Ir para a página 5 em `ProductsView` e digitar um termo que só devolve 2 resultados — confirmar que a lista continua visível e não fica vazia com contador errado.

### Grupo G — Responsividade Universal, Dark Mode e Acessibilidade
Testar pelo menos em:
- **Desktop:** `1920×1080`, `1440×900`, `1280×720`
- **Portátil/Tablet:** `1024×768`, `768×1024`
- **Smartphone:** `390×844`, `360×800`, `320×568`

Verificações:
- [ ] **TC-G01:** Zero scroll horizontal global em todas as resoluções acima.
- [ ] **TC-G02:** Todos os modais cabem no viewport (`max-h-[85vh]` / `90dvh`) com scroll interno apenas no corpo e botões de cabeçalho/rodapé visíveis.
- [ ] **TC-G03:** Em mobile, inputs têm `font-size >= 16px` (sem zoom automático do iOS) e alvos de toque críticos `>= 40–44px`.
- [ ] **TC-G04:** O botão flutuante do carrinho em `PosView` mobile não cobre conteúdo inacessível (respeita `safe-area-inset-bottom`).
- [ ] **TC-G05:** Navegação por teclado (`Tab`, `Shift+Tab`, `Enter`, `Escape`) — foco visível em todos os controlos; verificar se modais fecham com `Escape` e devolvem foco (reportar se faltar!).
- [ ] **TC-G06:** Contraste >= 4.5:1 tanto em modo claro como em modo escuro (`text-slate-500` sobre fundos escuros/claros, badges âmbar/esmeralda, botões desativados).
- [ ] **TC-G07:** Todos os botões só com ícone têm `aria-label` descritivo e ícones decorativos não poluem leitores de ecrã.
- [ ] **TC-G08:** Verificar `prefers-reduced-motion: reduce` desativa transições/animações.

### Grupo H — Consistência Matemática e Negócio
- [ ] **TC-H01:** Arredondamentos de ponto flutuante (ex.: `0.1 + 0.2`, descontos percentuais, divisão de pagamento misto em 3 partes com dízima periódica).
- [ ] **TC-H02:** Cálculo de IVA incluído vs excluído (`FiscalView` vs `PosView` vs `DashboardView`).
- [ ] **TC-H03:** Reconciliação entre `sales` e `payment_ledger` quando existem reembolsos parciais, comissões e pagamentos pendentes.
- [ ] **TC-H04:** Comportamento com `stock` negativo (`-14`) em alertas de stock baixo, valor de inventário (`Math.max(0, p.stock)`) e exportação CSV.
- [ ] **TC-H05:** Troca de filial (`activeBranchId`) na sidebar — verificar quais vistas filtram realmente por filial e reportar vazamento de dados entre filiais se alguma vista ignorar `branchId`!

---

## 4. Formato Obrigatório do Relatório da IA

Ao concluir os testes, a IA deve produzir um relatório em Português com exatamente esta estrutura:

### 1. Resumo Executivo
- Total de testes executados / aprovados / falhados / bloqueados.
- Ambientes e comandos realmente executados (e declarar explicitamente o que **não** pôde ser testado, ex.: falta de browser/Playwright ou falta de conta real).
- Veredicto de prontidão para produção: `APROVADO` | `APROVADO COM RESSALVAS` | `BLOQUEADO`.

### 2. Bugs e Falhas Encontrados (ordenados por severidade)

| ID | Severidade | Módulo | Ficheiro / Linha ou Endpoint | Passos para reproduzir | Resultado esperado | Resultado obtido | Correção recomendada |
|---|---|---|---|---|---|---|---|
| BUG-001 | `Crítico` / `Alto` / `Médio` / `Baixo` | ex.: `POS`, `Auth`, `Payments`, `UI` | `src/...:linha` | 1. ... 2. ... | ... | ... | ... |

**Critérios de severidade:**
- **Crítico:** perda/corrupção de dados, falha de segurança/isolamento entre tenants, exposição de segredos, crash que impede vender/abrir o app.
- **Alto:** cálculo financeiro/stock/fiscal incorreto, sincronização offline falha, fluxo principal partido, erro de build/lint/testes.
- **Médio:** quebra visual severa em mobile/desktop, texto cortado sem acesso ao valor, falta de validação/limite, ausência de paginação ou acessibilidade importante.
- **Baixo:** desalinhamentos menores, pluralização, melhorias de copy, micro-polimento.

### 3. Falhas Não Testáveis / Lacunas de Cobertura
- Lista objetiva de itens bloqueados (ex.: credenciais sandbox M-Pesa/e-Mola reais, câmara física, impressão térmica ESC/POS, regras de Firestore em emulador).

### 4. Priorização de Correção (Top 5)
- As 5 correções com maior impacto/risco para resolver primeiro.

---

## 5. Prompt Pronto a Colar noutra IA

> Copia e cola o texto abaixo noutra sessão de IA com acesso a este repositório:

```text
Lê o ficheiro PRD_QA_TESTES_POS_UNIVERSAL.md e executa todos os testes possíveis contra este projeto (CLI, inspeção de código, segurança, regras Firestore, backend Express, offline-first, matemática financeira, acessibilidade e stress break-ui).
Não alteres nenhum ficheiro de código nesta fase.
Devolve o relatório final exatamente no formato da Secção 4 (Resumo Executivo, Tabela de Bugs com ficheiro:linha e passos para reproduzir, Lacunas não testáveis e Top 5 correções).
Sê honesto sobre o que executaste em runtime vs inspeção estática.
```
