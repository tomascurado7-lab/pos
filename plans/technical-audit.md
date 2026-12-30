# Auditoria Técnica & Plano de Melhorias — POS UNIVERSAL

## 1. Corrigido neste ciclo

| Área | Ficheiro | Problema | Solução aplicada |
| --- | --- | --- | --- |
| Permissão Firestore (Equipa) | `src/lib/posService.ts` | `saveMember` enviava o campo `uid` dentro de `updateDoc`, violando `affectedKeys().hasOnly(['displayName', 'email', 'role', 'permissions', 'branchId', 'active', 'updatedAt'])` em `firestore.rules` quando um membro convidado ainda não tinha `uid`. | Payload de `updateDoc` separado (`mutableData`) sem o campo `uid`. |
| Mobile / Viewport | `src/index.css`, `src/App.tsx`, `src/components/views/PosView.tsx`, `src/components/AuthScreen.tsx`, `src/components/OnboardingWizard.tsx` | Uso de `100vh` (provoca saltos com a barra do Safari/Chrome móvel), ausência de `overscroll-behavior: contain`, ausência de `scroll-padding-block-start` e risco de zoom em inputs `< 16px` no iOS. | Adicionado `dvh`, `.scroll-contain`, `scroll-padding-block-start: 4.5rem`, regra `@media (max-width: 767px)` com `font-size: max(16px, 1em)` e safe-area insets. |
| Acessibilidade & Ações | `PosView.tsx`, `ProductsView.tsx`, `BarcodeScannerModal.tsx`, `PWAInstallButton.tsx`, `AdminOpsViews.tsx` | Botões de fecho/remoção sem `aria-label` descritivo e alvos táteis pequenos no carrinho móvel. | Adicionados `aria-label` contextuais, `aria-current="page"` na navegação e alvos táteis maiores no mobile. |

## 2. Segurança & Conformidade (estado honesto)

- **Multi-tenant (`firestore.rules`):** todas as coleções operacionais estão aninhadas em `organizations/{orgId}` e verificam pertença/propriedade. **Nota preventiva:** sempre que criar ou editar funções `updateDoc` em `src/lib/posService.ts`, comparar manualmente as chaves enviadas com `affectedKeys().hasOnly(...)` em `firestore.rules` para evitar erros de permissão silenciosos em produção.
- **Pagamentos Moçambique (M-Pesa, e-Mola, mKesh):** adaptadores marcados como `pending_credentials` até configuração das chaves comerciais oficiais do operador.
- **Módulo Fiscal AT:** desacoplado das vendas e marcado honestamente como `pending_validation` até certificação formal.

## 3. Desempenho & Bundle (próximos passos recomendados)

1. **Code splitting por vista (`React.lazy`):** `recharts` (Painel/Relatórios) e `@zxing/browser` (Scanner) podem ser carregados sob demanda, reduzindo substancialmente o bundle inicial (~4.5 MB pré-gzip) e acelerando o primeiro carregamento em redes móveis 3G/4G.
2. **Paginação Firestore (`startAfter`):** `fetchOrgCollection` limita hoje `products` a 200 e `sales` a 150 documentos. Para estabelecimentos com catálogo grande, adicionar paginação incremental ou pesquisa indexada.
3. **Cache de sessão e leitura:** avaliar listeners `onSnapshot` seletivos apenas para `cashSessions` e `sales` do dia no terminal POS ativo, reduzindo leituras completas em `loadOrgData`.

## 4. Testes Automatizados Recomendados

O projeto não tem ainda suite de testes unitários. Prioridades com **Vitest**:
- Cálculos de subtotal, limite de desconto por perfil (`maxCashierDiscountPct`), imposto e troco.
- Fila offline (`src/lib/offlineDb.ts`): gravação, leitura, remoção e garantia de idempotência via `clientOperationId`.
- Consistência de schemas `save*` em `src/lib/posService.ts` face às chaves permitidas em `firestore.rules`.

## 5. Prevenção Arquitetural

- **Helper único de sanitização para updates Firestore:** criar utilitários tipados (`pickKeys`) em `src/lib/posService.ts` para garantir que operações de atualização nunca incluem campos imutáveis (`uid`, `createdAt`, `orgId`).
