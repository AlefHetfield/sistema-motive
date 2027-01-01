/**
 * Define a URL base para todas as chamadas de API.
 * Em produção, usa o mesmo domínio (origin).
 * Em desenvolvimento, usa localhost:3000.
 */
import { API_BASE_URL } from '../config/api';

export async function previewContract(data, signal) {
    const response = await fetch(`${API_BASE_URL}/api/contracts/preview`, {
        method: 'POST', credentials: 'include', signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    if (!response.ok) {
        const error = await apiError(response, 'Não foi possível carregar a prévia.');
        error.status = response.status;
        throw error;
    }
    if (!response.headers.get('content-type')?.includes('application/pdf')) throw new Error('A API da prévia precisa ser atualizada para gerar PDF.');
    return response.blob();
}

export async function taskApi(path = '', { method = 'GET', body, signal } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/tasks${path}`, {
        method, credentials: 'include', signal,
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw await apiError(response, 'Não foi possível acessar as tarefas.');
    return response.status === 204 ? null : response.json();
}

async function noteRequest(base, path, { method = 'GET', body, signal, expectedUserId } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/${base}${path}`, {
        method, credentials: 'include', signal,
        headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(expectedUserId ? { 'X-Note-User': String(expectedUserId) } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw await apiError(response, 'Não foi possível acessar as notas.');
    return response.status === 204 ? null : response.json();
}

export const notesApi = (path = '', options = {}) => noteRequest('notes', path, options);
export const noteLabelsApi = (path = '', options = {}) => noteRequest('note-labels', path, options);

export async function fetchMatriculaMetadata(signal) {
    const response = await fetch(`${API_BASE_URL}/api/matriculas/metadata`, { credentials: 'include', signal });
    if (!response.ok) throw await apiError(response, 'Não foi possível carregar a base de matrículas.');
    return response.json();
}

export async function fetchReceiptCompany(cnpj) {
    const fallback = 'Não foi possível consultar o CNPJ. Tente novamente ou preencha os dados manualmente.';
    let response;
    try {
        response = await fetch(`${API_BASE_URL}/api/receipts/company`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cnpj }),
            signal: AbortSignal.timeout(12000),
        });
    } catch {
        throw new Error(fallback);
    }
    if (!response.ok) throw await apiError(response, fallback);
    const company = await response.json().catch(() => null);
    if (!company?.nome) throw new Error(fallback);
    return company;
}

// A busca como planta: as quadras dos achados ou, se forem muitas, os bairros e quadras para escolher.
export async function fetchMatriculaPlan(filters, signal) {
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => String(value).trim()));
    const response = await fetch(`${API_BASE_URL}/api/matriculas/planta?${params}`, { credentials: 'include', signal });
    if (!response.ok) throw await apiError(response, 'Não foi possível buscar as matrículas.');
    return response.json();
}

const apiError = async (response, fallback) => {
    const data = await response.json().catch(() => ({}));
    if ((response.status === 401 || data.code === 'SESSION_CHANGED') && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('motive:preserve-note-draft'));
        window.dispatchEvent(new Event('motive:unauthorized'));
    }
    return Object.assign(new Error(data.error || fallback), { status: response.status, code: data.code, data });
};

// Loga a URL base uma vez para facilitar diagnóstico em prod/dev
if (typeof window !== 'undefined') {
    // Evita log repetitivo
    if (!window.__API_BASE_URL_LOGGED__) {
        window.__API_BASE_URL_LOGGED__ = true;
        console.log('[API] Base URL:', API_BASE_URL);
    }
}

/**
 * Busca todos os clientes do backend.
 * @returns {Promise<Array>} Uma promessa que resolve para a lista de clientes.
 */
export async function fetchClients() {
    const response = await fetch(`${API_BASE_URL}/api/clients`, {
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar clientes.');
    return response.json();
}

/**
 * Busca um único cliente pelo ID.
 * @param {number|string} clientId O ID do cliente.
 * @returns {Promise<Object>} Uma promessa que resolve para os dados do cliente.
 */
export async function fetchClient(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}`, {
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar dados do cliente.');
    return response.json();
}

export async function fetchClientCommissionReport(ids, scope, signal) {
    const response = await fetch(`${API_BASE_URL}/api/clients/commission-report`, {
        method: 'POST',
        credentials: 'include',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, scope }),
    });
    if (!response.ok) throw await apiError(response, 'Não foi possível gerar o relatório de comissões.');
    return response.json();
}

export async function fetchClientActivities(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/activities`, {
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar o histórico do cliente.');
    return response.json();
}

export async function fetchClientSimulations(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/simulations`, {
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar as simulações do cliente.');
    return response.json();
}

export async function saveClientSimulation(clientId, simulationData) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/simulations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(simulationData),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao salvar a simulação no cliente.');
    }
    return response.json();
}

export async function deleteClientSimulation(clientId, simulationId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/simulations/${simulationId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao excluir a simulação.');
    }
}

export async function fetchClientContracts(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/contracts`, {
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar os contratos do cliente.');
    return response.json();
}

export async function createClientContract(clientId, contractData) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/contracts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(contractData),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao gerar o contrato.');
    }
    return response.json();
}

/** Os contratos gerados que a pessoa pode ver, sem os documentos das partes. */
export async function fetchContracts() {
    const response = await fetch(`${API_BASE_URL}/api/contracts`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar os contratos.');
    return response.json();
}

/** Um contrato gerado com todos os dados, para abrir de novo. */
export async function fetchContract(contractId) {
    const response = await fetch(`${API_BASE_URL}/api/contracts/${contractId}`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao abrir o contrato.');
    return response.json();
}

export async function createStandaloneContract(contractData) {
    const response = await fetch(`${API_BASE_URL}/api/contracts/standalone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(contractData),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao gerar o contrato avulso.');
    }
    return response.json();
}

export async function createContractWithNewClient(contractData) {
    const response = await fetch(`${API_BASE_URL}/api/contracts/from-new-client`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(contractData),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao cadastrar o comprador e gerar o contrato.');
    }
    return response.json();
}

export async function downloadContractDocx(contractId) {
    const response = await fetch(`${API_BASE_URL}/api/contracts/${contractId}/download`, {
        credentials: 'include',
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao baixar o contrato.');
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    return { blob, fileName: match?.[1] || 'Contrato.docx' };
}

export async function deleteClientContract(contractId) {
    const response = await fetch(`${API_BASE_URL}/api/contracts/${contractId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Falha ao excluir o contrato.');
    }
}

export async function fetchProperties(filters = {}) {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value !== null && value !== undefined));
    const response = await fetch(`${API_BASE_URL}/api/properties?${query}`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar os imóveis.');
    return response.json();
}

export async function fetchPropertyDetails(propertyId, { signal } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${encodeURIComponent(propertyId)}`, {
        credentials: 'include', signal,
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar os dados do imóvel.');
    return response.json();
}

export async function fetchCalendarStatus() {
    const response = await fetch(`${API_BASE_URL}/api/calendar/status`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao verificar a integração com o Google Agenda.');
    return response.json();
}

// Quadro "Mercado" do Dashboard: indicadores do Banco Central e manchetes de crédito imobiliário.
export async function fetchMarketOverview() {
    const response = await fetch(`${API_BASE_URL}/api/market`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao carregar os dados do mercado.');
    return response.json();
}

// Tempo em Sumaré; null quando a previsão está fora do ar.
export async function fetchWeather() {
    const response = await fetch(`${API_BASE_URL}/api/weather`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao carregar a previsão do tempo.');
    return (await response.json()).weather;
}

export async function fetchCalendarEvents(timeMin, timeMax) {
    const query = new URLSearchParams({ timeMin, timeMax });
    const response = await fetch(`${API_BASE_URL}/api/calendar/events?${query}`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao carregar os compromissos.');
    return response.json();
}

// Nomes da equipe para escolher o corretor do compromisso.
export async function fetchCalendarBrokers() {
    const response = await fetch(`${API_BASE_URL}/api/calendar/brokers`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao carregar os corretores.');
    const { brokers } = await response.json();
    return Array.isArray(brokers) ? brokers : [];
}

export async function createCalendarEvent(event) {
    const response = await fetch(`${API_BASE_URL}/api/calendar/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(event),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao criar o compromisso.');
    return response.json();
}

export async function updateCalendarEvent(eventId, event) {
    const response = await fetch(`${API_BASE_URL}/api/calendar/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(event),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao atualizar o compromisso.');
    return response.json();
}

export async function deleteCalendarEvent(eventId) {
    const response = await fetch(`${API_BASE_URL}/api/calendar/events/${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao cancelar o compromisso.');
}

export async function downloadPropertiesBackup() {
    const response = await fetch(`${API_BASE_URL}/api/properties/backup`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao gerar o backup do mapa.');
    const metadata = await response.clone().json().catch(() => ({}));
    const disposition = response.headers.get('Content-Disposition') || '';
    const fileName = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `backup-mapa-motive-${new Date().toISOString().slice(0, 10)}.json`;
    return {
        blob: await response.blob(),
        fileName,
        count: Number(response.headers.get('X-Property-Count') || metadata.count || 0),
    };
}

export async function clearAllProperties(confirmation) {
    const response = await fetch(`${API_BASE_URL}/api/properties/all`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirmation }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao limpar o mapa.');
    return response.json();
}

export async function fetchNextPropertyReference(propertyType) {
    const query = new URLSearchParams({ propertyType: propertyType || 'Outro' });
    const response = await fetch(`${API_BASE_URL}/api/properties/next-reference?${query}`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao gerar a referência do imóvel.');
    return response.json();
}

export async function fetchPropertySitePreview(sourceUrl) {
    const response = await fetch(`${API_BASE_URL}/api/properties/site-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sourceUrl }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar a foto do anúncio.');
    return response.json();
}

// `large`: prévia grande em JPG (2048 px), para fotos que o navegador não abre, como HEIC.
export function propertyDriveThumbUrl(fileId, { large = false } = {}) {
    return fileId ? `${API_BASE_URL}/api/properties/drive-thumb/${encodeURIComponent(fileId)}${large ? '?size=large' : ''}` : '';
}

export function propertyDriveImageUrl(fileId) {
    return fileId ? `${API_BASE_URL}/api/properties/drive-image/${encodeURIComponent(fileId)}` : '';
}

export async function fetchPropertyDrivePreview(driveFolderUrl) {
    const response = await fetch(`${API_BASE_URL}/api/properties/drive-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ driveFolderUrl }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar as fotos do imóvel.');
    return response.json();
}

// Como estão as fotos de cada imóvel: [{ propertyId, ok, fix, redo, edited, updatedAt }].
export async function fetchPhotoDesks() {
    const response = await fetch(`${API_BASE_URL}/api/properties/photo-desks`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar como estão as fotos dos imóveis.');
    return (await response.json()).desks;
}

// Todas as capas guardadas: [{ propertyId, settings (sem legenda nem carrossel), updatedAt, updatedByName }].
export async function fetchPostCovers() {
    const response = await fetch(`${API_BASE_URL}/api/properties/post-covers`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar as capas guardadas.');
    return (await response.json()).covers;
}

// Última capa de post montada para o imóvel ({ settings, updatedAt, updatedByName } ou null).
export async function fetchPropertyPostCover(propertyId, { signal } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/post-cover`, { credentials: 'include', signal });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar a capa guardada do imóvel.');
    return (await response.json()).cover;
}

export async function savePropertyPostCover(propertyId, settings) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/post-cover`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao guardar a capa do imóvel.');
    return (await response.json()).cover;
}

// Análise e ajustes de cada foto do imóvel (Drive ou Google Fotos): [{ driveId, analysis, settings, updatedAt, updatedByName }].
export async function fetchPropertyPhotoEdits(propertyId, { signal } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/photo-edits`, { credentials: 'include', signal });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar os ajustes das fotos.');
    return (await response.json()).edits;
}

// edits: [{ driveId, analysis, settings? }] (sem settings, só a análise). Devolve a lista inteira atualizada.
export async function savePropertyPhotoEdits(propertyId, edits, { keepalive = false } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/photo-edits`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edits }),
        keepalive,
    });
    if (!response.ok) throw await apiError(response, 'Falha ao guardar os ajustes das fotos.');
    return (await response.json()).edits;
}

// Ordem e escolha das fotos do anúncio: { order, hidden } ou null (ordem da pasta).
export async function savePropertyPhotoSelection(propertyId, selection, { keepalive = false } = {}) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${encodeURIComponent(propertyId)}/photo-selection`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        // Os cômodos vão sempre, mesmo vazios: sem eles, a API entende que é uma tela antiga e mantém os guardados.
        body: JSON.stringify({ selection: selection && { rooms: {}, ...selection } }),
        keepalive,
    });
    if (!response.ok) throw await apiError(response, 'Falha ao guardar a ordem das fotos.');
    return (await response.json()).selection;
}

export async function fetchPropertyDrivePhotos(propertyId) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${propertyId}/drive-photos`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar as fotos do imóvel.');
    return response.json();
}

export async function refreshPropertyDrivePhotos(cursor = 0, limit = 10) {
    const response = await fetch(`${API_BASE_URL}/api/properties/refresh-drive-photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ cursor, limit }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao atualizar as fotos do imóvel.');
    return response.json();
}

export async function fetchPropertyListingRefresh(signal) {
    const response = await fetch(`${API_BASE_URL}/api/properties/refresh-listings/current`, { credentials: 'include', signal });
    if (!response.ok) throw await apiError(response, 'Não foi possível verificar a atualização dos imóveis.');
    return response.json();
}

export async function refreshPropertyListings({ action = 'start', jobId } = {}, signal) {
    const response = await fetch(`${API_BASE_URL}/api/properties/refresh-listings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', signal,
        body: JSON.stringify({ action, ...(jobId ? { jobId } : {}) }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao atualizar os anúncios.');
    return response.json();
}

export async function createProperty(property) {
    const response = await fetch(`${API_BASE_URL}/api/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(property),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao cadastrar o imóvel.');
    return response.json();
}

export async function updateProperty(propertyId, property) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${propertyId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(property),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao atualizar o imóvel.');
    return response.json();
}

export async function setPropertyFavorite(propertyId, isFavorite) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${propertyId}/favorite`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ isFavorite }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao atualizar o favorito.');
    return response.json();
}

export async function deleteProperty(propertyId) {
    const response = await fetch(`${API_BASE_URL}/api/properties/${propertyId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao excluir o imóvel.');
}

export async function geocodePropertyAddress(address) {
    const response = await fetch(`${API_BASE_URL}/api/properties/geocode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ address }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao localizar o endereço.');
    return response.json();
}

export async function geocodePropertyPlace(placeId) {
    const response = await fetch(`${API_BASE_URL}/api/properties/geocode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ placeId }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao localizar o endereço selecionado.');
    return response.json();
}

export async function reverseGeocodePropertyCoordinates(latitude, longitude) {
    const response = await fetch(`${API_BASE_URL}/api/properties/reverse-geocode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ latitude, longitude }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao identificar o endereço deste ponto.');
    return response.json();
}

export async function importProperties(content, format) {
    const response = await fetch(`${API_BASE_URL}/api/properties/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content, format }),
    });
    if (!response.ok) throw await apiError(response, 'Falha ao importar os imóveis.');
    return response.json();
}

/**
 * Salva um cliente (cria um novo ou atualiza um existente).
 * @param {Object} clientData Os dados do cliente.
 * @returns {Promise<Object>} Uma promessa que resolve para os dados do cliente salvo.
 */
export async function saveClient(clientData) {
    // Proteção contra clientData undefined
    if (!clientData) {
        console.error('[API] saveClient chamado com clientData undefined', clientData);
        throw new Error('Dados do cliente não fornecidos');
    }
    
    const { id, ...data } = clientData;
    delete data.statusSince; // Informação calculada pelo servidor, não é um campo editável.
    const url = id ? `${API_BASE_URL}/api/clients/${id}` : `${API_BASE_URL}/api/clients`;
    const method = id ? 'PUT' : 'POST';

    try {
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data)
        });
        
        if (!response.ok) {
            throw await apiError(response, `Falha ao salvar cliente (${response.status})`);
        }
        
        const result = await response.json();
        
        // Proteção - garantir que temos um objeto válido
        if (!result || typeof result !== 'object') {
            console.warn('[API] Resposta inválida do servidor ao salvar cliente:', result);
            throw new Error('Resposta inválida do servidor');
        }
        
        return result;
    } catch (error) {
        console.error('[API] Erro detalhado em saveClient:', error, { url, method, data });
        throw error;
    }
}

export async function fetchTrashedClients() {
    const response = await fetch(`${API_BASE_URL}/api/clients/trash`, { credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Não foi possível abrir a lixeira.');
    return response.json();
}

export async function restoreClient(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/restore`, { method: 'POST', credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Não foi possível restaurar o cliente.');
}

// Apaga de vez um cliente que já está na lixeira. Não tem volta.
export async function purgeClient(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}/permanent`, { method: 'DELETE', credentials: 'include' });
    if (!response.ok) throw await apiError(response, 'Não foi possível apagar o cliente.');
}

/**
 * Manda um cliente para a lixeira (pode ser restaurado depois).
 * @param {number|string} clientId O ID do cliente a ser excluído.
 */
export async function deleteClient(clientId) {
    const response = await fetch(`${API_BASE_URL}/api/clients/${clientId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao excluir cliente.');
}

/**
 * Busca todos os usuários do backend.
 * @returns {Promise<Array>} Uma promessa que resolve para a lista de usuários.
 */
// Interessados: a API só devolve os que a pessoa pode ver.
async function leadRequest(path = '', method = 'GET', body) {
    const response = await fetch(`${API_BASE_URL}/api/leads${path}`, {
        method,
        credentials: 'include',
        ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (!response.ok) throw await apiError(response, 'Não foi possível falar com o servidor. Tente novamente.');
    return response.status === 204 ? null : response.json();
}
export const fetchLeads = () => leadRequest();
export const fetchLeadEvents = id => leadRequest(`/${id}/events`);
/** Cria (sem `id`) ou grava só o que mudou. */
export const saveLead = (id, data) => leadRequest(id ? `/${id}` : '', id ? 'PATCH' : 'POST', data);
export const registerLeadContact = (id, contact) => leadRequest(`/${id}/contacts`, 'POST', contact);
export const deleteLead = id => leadRequest(`/${id}`, 'DELETE');

export async function fetchUsers() {
    const response = await fetch(`${API_BASE_URL}/api/users`, {
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao buscar usuários.');
    return response.json();
}

/**
 * Healthcheck da API/DB com timeout para não bloquear
 * @returns {Promise<Object>} status da API e do banco se o backend expõe `/api/health`
 */
export async function getHealth() {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 segundos timeout

        const response = await fetch(`${API_BASE_URL}/api/health`, {
            credentials: 'include',
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        // Se a rota não existir, ainda assim retornamos algo útil
        if (!response.ok) {
            return { ok: false, status: response.status, message: 'Health endpoint indisponível' };
        }
        const data = await response.json().catch(() => ({}));
        return { ok: true, ...data };
    } catch (error) {
        if (error.name === 'AbortError') {
            return { ok: false, status: 'timeout', message: 'Health check timeout (API lenta)' };
        }
        return { ok: false, message: error.message };
    }
}

/**
 * Salva um usuário (cria um novo ou atualiza um existente).
 * @param {Object} userData Os dados do usuário.
 * @returns {Promise<Object>} Uma promessa que resolve para os dados do usuário salvo.
 */
export async function saveUser(userData) {
    const { id, ...data } = userData;
    const url = id ? `${API_BASE_URL}/api/users/${id}` : `${API_BASE_URL}/api/users`;
    const method = id ? 'PUT' : 'POST';

    const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data)
    });
    if (!response.ok) throw await apiError(response, 'Falha ao salvar usuário.');
    return response.json();
}

/**
 * Exclui um usuário do backend.
 * @param {number|string} userId O ID do usuário a ser excluído.
 */
export async function deleteUser(userId) {
    const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!response.ok) throw await apiError(response, 'Falha ao excluir usuário.');
}
