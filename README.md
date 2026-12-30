# POS UNIVERSAL

Plataforma SaaS multiempresa, multissetorial, responsiva e instalável (PWA) de ponto de venda, caixa, stock, compras, clientes, gestão financeira, módulo fiscal desacoplado (Moçambique) e administração de plataforma.

## Arquitetura Implementada
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (modo claro e escuro), Recharts, `@zxing/browser` (scanner por câmara EAN-13/EAN-8/UPC-A/Code 128/QR Code) e `vite-plugin-pwa`.
- **Backend e Segurança**: Firebase Authentication (Google Sign-In) + Cloud Firestore com isolamento multi-tenant rigoroso em `firestore.rules` (regras validadas via ESLint e implantadas).
  - *Nota técnica*: o projeto atingiu o limite de quota do Cloud SQL (máx. 2 apps por projeto), pelo que a persistência foi provisionada em Firebase Firestore.
- **Offline-first**: IndexedDB (`src/lib/offlineDb.ts`) armazena cache do catálogo de produtos e fila de vendas pendentes com `clientOperationId` único para sincronização idempotente quando a ligação regressa.

## Documentação Adicional
- `FISCAL_COMPLIANCE.md` — Estado real do módulo fiscal para Moçambique (AT).
- `PAYMENT_INTEGRATIONS.md` — Adaptadores de pagamento (Dinheiro, M-Pesa, e-Mola, mKesh, Cartão, Transferência, Crédito).
- `OFFLINE_SYNC.md` — Estratégia de fila offline e sincronização idempotente.
- `security_spec.md` — Especificação de invariantes de segurança e casos adversariais.
