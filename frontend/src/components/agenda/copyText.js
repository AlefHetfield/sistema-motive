import { toast } from 'sonner';

// Copia um texto pronto para colar no WhatsApp.
export default async function copyText(text, message = 'Copiado. É só colar no WhatsApp.') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error('Não foi possível copiar.');
  }
}
