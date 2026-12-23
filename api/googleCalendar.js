import crypto from 'crypto';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';
// Tipo escolhido no formulário; eventos antigos sem tipo continuam reconhecidos pelo título.
export const CALENDAR_EVENT_TYPES = ['visita', 'captacao', 'engenharia', 'folga', 'outro'];
const SYSTEM_PROPERTY_KEYS = ['eventType', 'propertyId', 'clientName', 'brokerName'];
let cachedToken = null;

const base64Url = value => Buffer.from(value).toString('base64url');

const calendarCredentials = () => ({
  email: process.env.GOOGLE_CALENDAR_CLIENT_EMAIL || process.env.GOOGLE_DRIVE_CLIENT_EMAIL,
  privateKey: (process.env.GOOGLE_CALENDAR_PRIVATE_KEY || process.env.GOOGLE_DRIVE_PRIVATE_KEY)?.replace(/\\n/g, '\n'),
  calendarId: process.env.GOOGLE_CALENDAR_ID,
});

export const googleCalendarIsConfigured = () => {
  const { email, privateKey, calendarId } = calendarCredentials();
  return Boolean(email && privateKey && calendarId);
};

const serviceAccountToken = async () => {
  const { email, privateKey } = calendarCredentials();
  if (!email || !privateKey) {
    const error = new Error('Configure as credenciais da conta de serviço do Google Calendar.');
    error.status = 503;
    throw error;
  }
  if (cachedToken?.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64Url(JSON.stringify({
    iss: email,
    scope: CALENDAR_SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }))}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url');
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.access_token) {
    const error = new Error(result.error_description || 'Não foi possível autenticar no Google Calendar.');
    error.status = 502;
    throw error;
  }
  cachedToken = { value: result.access_token, expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000 };
  return cachedToken.value;
};

const calendarRequest = async (path, { method = 'GET', params = {}, body } = {}) => {
  const { calendarId } = calendarCredentials();
  if (!calendarId) {
    const error = new Error('Configure GOOGLE_CALENDAR_ID no servidor.');
    error.status = 503;
    throw error;
  }
  const url = new URL(`${CALENDAR_API}/${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  });
  const token = await serviceAccountToken();
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const googleMessage = result.error?.message;
    const message = response.status === 404
      ? 'Calendário não encontrado. Confira o ID e compartilhe a agenda com a conta de serviço.'
      : response.status === 403
        ? 'A conta de serviço não tem permissão para acessar ou alterar este calendário.'
        : googleMessage || 'Não foi possível acessar o Google Calendar.';
    const error = new Error(message);
    error.status = response.status >= 400 && response.status < 500 ? 422 : 502;
    throw error;
  }
  return result;
};

const calendarPath = suffix => {
  const { calendarId } = calendarCredentials();
  return `calendars/${encodeURIComponent(calendarId)}/${suffix}`;
};

export const normalizeEvent = event => ({
  id: event.id,
  title: event.summary || 'Sem título',
  description: event.description || '',
  location: event.location || '',
  start: event.start || {},
  end: event.end || {},
  status: event.status,
  htmlLink: event.htmlLink || '',
  recurringEventId: event.recurringEventId || null,
  propertyId: event.extendedProperties?.private?.propertyId || null,
  clientName: event.extendedProperties?.private?.clientName || '',
  brokerName: event.extendedProperties?.private?.brokerName || '',
  eventType: CALENDAR_EVENT_TYPES.includes(event.extendedProperties?.private?.eventType) ? event.extendedProperties.private.eventType : '',
  createdBySystem: event.extendedProperties?.private?.source === 'sistema-motive',
  creator: event.creator?.displayName || event.creator?.email || '',
  updatedAt: event.updated || null,
});

export const listCalendarEvents = async ({ timeMin, timeMax }) => {
  const result = await calendarRequest(calendarPath('events'), {
    params: {
      timeMin,
      timeMax,
      timeZone: DEFAULT_TIME_ZONE,
      singleEvents: true,
      orderBy: 'startTime',
      showDeleted: false,
      maxResults: 2500,
    },
  });
  return (result.items || []).map(normalizeEvent);
};

// Na edição (patch), o Google mantém as chaves que não forem enviadas; para apagar uma, envia-se null.
// Assim, trocar uma visita por folga não deixa cliente ou imóvel antigos para trás.
const systemProperties = (input, { patch }) => {
  const properties = { source: 'sistema-motive' };
  SYSTEM_PROPERTY_KEYS.forEach(key => {
    const value = input[key] === null || input[key] === undefined ? '' : String(input[key]).trim();
    if (value) properties[key] = value;
    else if (patch) properties[key] = null;
  });
  return properties;
};

// Pelo mesmo motivo, ao trocar dia inteiro por horário (ou o contrário) o formato antigo é apagado:
// sem isso o Google fica com data e horário juntos e recusa ("Invalid start time").
const eventTiming = (input, { patch }) => {
  const moment = value => input.allDay
    ? { date: value, ...(patch ? { dateTime: null, timeZone: null } : {}) }
    : { dateTime: value, timeZone: DEFAULT_TIME_ZONE, ...(patch ? { date: null } : {}) };
  return { start: moment(input.start), end: moment(input.end) };
};

// Sem "reminders": no Google, o lembrete vale só para a conta que grava (aqui, a conta de serviço), então não avisaria ninguém.
export const buildEventPayload = (input, { patch = false } = {}) => ({
  summary: String(input.title || '').trim(),
  description: String(input.description || '').trim(),
  location: String(input.location || '').trim(),
  ...eventTiming(input, { patch }),
  extendedProperties: { private: systemProperties(input, { patch }) },
});

export const createCalendarEvent = async input => normalizeEvent(await calendarRequest(calendarPath('events'), {
  method: 'POST',
  params: { sendUpdates: 'none' },
  body: buildEventPayload(input),
}));

export const updateCalendarEvent = async (eventId, input) => normalizeEvent(await calendarRequest(calendarPath(`events/${encodeURIComponent(eventId)}`), {
  method: 'PATCH',
  params: { sendUpdates: 'none' },
  body: buildEventPayload(input, { patch: true }),
}));

export const deleteCalendarEvent = eventId => calendarRequest(calendarPath(`events/${encodeURIComponent(eventId)}`), {
  method: 'DELETE',
  params: { sendUpdates: 'none' },
});
