# Conformidade Fiscal — Moçambique (AT)

O módulo fiscal está **desacoplado** das vendas comerciais e funciona como registo imutável de preparação documental (`fatura`, `fatura_recibo`, `recibo`, `nota_credito`, `nota_debito`, `guia_remessa`).

## Estado Atual
**Não certificado / Pendente de validação formal junto da Autoridade Tributária de Moçambique.**

## Requisitos antes de uso fiscal definitivo
1. Confirmar legislação, taxas de imposto e séries documentais vigentes junto da AT e do contabilista certificado.
2. Obter certificação/autorização de software aplicável antes de emitir documentos com validade fiscal.
3. Nunca apagar documentos fiscais emitidos (bloqueado também nas regras de segurança `firestore.rules`). Correções devem ser registadas via Nota de Crédito ou Nota de Débito.
