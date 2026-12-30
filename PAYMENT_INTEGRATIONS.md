# Integrações de Pagamento

Os seguintes métodos estão preparados na interface e na estrutura de adaptadores (`paymentConfigs`):

- **Dinheiro**: Operacional localmente com cálculo de troco e atualização automática do turno de caixa.
- **Cartão bancário**: Operacional em modo manual após confirmação no TPA físico.
- **Transferência bancária**: Registo manual; valide sempre o comprovativo antes de marcar como pago.
- **Crédito autorizado**: Integrado ao saldo de conta corrente do cliente.
- **M-Pesa / e-Mola / mKesh**: **Pendente de credenciais.** Nenhuma chave secreta de API é armazenada no frontend ou no Firestore. Requer contrato comercial com a operadora e backend proxy dedicado para confirmação verificada via callback/consulta oficial.
