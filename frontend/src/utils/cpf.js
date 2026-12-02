// Exibe o CPF como 000.000.000-00; valores incompletos são formatados até onde houver dígitos.
export function formatCPF(value) {
    const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
    return digits
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}
