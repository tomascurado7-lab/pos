# Funcionamento Offline e Sincronização Idempotente

- O Service Worker é configurado via `vite-plugin-pwa` para funcionamento instalável (Android, iPhone/iPad Safari e Desktop).
- O catálogo de produtos é gravado automaticamente em cache local (`IndexedDB` — `src/lib/offlineDb.ts`) após cada carregamento online.
- Quando `navigator.onLine` é falso, as vendas são enfileiradas localmente com um `clientOperationId` único.
- Ao recuperar conectividade (ou manualmente em **Vendas → Sincronizar**), cada operação é verificada contra o Firestore por `clientOperationId` antes de gravar, evitando duplicações.
- **Emissão fiscal offline**: não ativada por omissão — documentos fiscais definitivos devem respeitar o procedimento formal autorizado pela AT.
