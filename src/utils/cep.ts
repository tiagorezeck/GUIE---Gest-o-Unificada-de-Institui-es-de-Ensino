import { maskCEP, maskUF } from './masks';

export interface CepLookupResult {
  found: boolean;
  cep: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  error?: string;
}

/**
 * Busca automática de endereço pelo CEP utilizando a base oficial ViaCEP.
 * Se o CEP for inválido, não encontrado ou estiver sem internet, retorna
 * found=false para que o usuário possa preencher/editar manualmente.
 */
export async function fetchAddressByCep(rawCep: string): Promise<CepLookupResult> {
  const cleanZip = String(rawCep || '').replace(/\D/g, '');
  const formattedCep = maskCEP(cleanZip);

  if (cleanZip.length !== 8) {
    return {
      found: false,
      cep: formattedCep,
      street: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: '',
      error: 'Informe os 8 dígitos do CEP para buscar.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(`https://viacep.com.br/ws/${cleanZip}/json/`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data?.erro) {
      return {
        found: false,
        cep: formattedCep,
        street: '',
        complement: '',
        neighborhood: '',
        city: '',
        state: '',
        error: 'CEP não encontrado na base dos Correios. Preencha o endereço manualmente.',
      };
    }

    return {
      found: true,
      cep: maskCEP(data.cep || cleanZip),
      street: String(data.logradouro || '').trim(),
      complement: String(data.complemento || '').trim(),
      neighborhood: String(data.bairro || '').trim(),
      city: String(data.localidade || '').trim(),
      state: maskUF(String(data.uf || '')),
    };
  } catch {
    return {
      found: false,
      cep: formattedCep,
      street: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: '',
      error: 'Não foi possível consultar o CEP automaticamente. Edite o endereço manualmente.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
