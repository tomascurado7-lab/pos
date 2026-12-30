import type { PaymentProviderId, ProviderCatalogEntry } from '../types';
import { PaymentError } from '../types';
import type { PaymentProviderAdapter } from './base';
import { MpesaAdapter } from './mpesa';
import { EmolaAdapter } from './emola';
import { MkeshAdapter } from './mkesh';
import { GenericApprovedAdapter } from './bankGateway';

export class ProviderRegistry {
  private readonly adapters = new Map<PaymentProviderId, PaymentProviderAdapter>();

  constructor(customAdapters?: PaymentProviderAdapter[]) {
    const defaults: PaymentProviderAdapter[] = [
      new MpesaAdapter(),
      new EmolaAdapter(),
      new MkeshAdapter(),
      new GenericApprovedAdapter('bank_gateway'),
      new GenericApprovedAdapter('custom_approved'),
    ];
    for (const adapter of defaults) {
      this.adapters.set(adapter.id, adapter);
    }
    if (customAdapters) {
      for (const adapter of customAdapters) {
        this.adapters.set(adapter.id, adapter);
      }
    }
  }

  public register(adapter: PaymentProviderAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  public get(providerId: string): PaymentProviderAdapter {
    const adapter = this.adapters.get(providerId as PaymentProviderId);
    if (!adapter) {
      throw new PaymentError(
        'UNKNOWN_PROVIDER',
        `Fornecedor de pagamento "${providerId}" não suportado ou não aprovado pela plataforma.`,
        400,
      );
    }
    return adapter;
  }

  public listCatalog(): ProviderCatalogEntry[] {
    return Array.from(this.adapters.values()).map((a) => a.catalog);
  }
}
