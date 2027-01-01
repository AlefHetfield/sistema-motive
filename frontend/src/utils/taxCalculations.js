// src/utils/taxCalculations.js

/**
 * Valores de cada ano. Quando saírem o teto do INSS e a tabela de IR de 2027, entram aqui e em `getParametrosPorAno`.
 */
export const SALARIO_MINIMO_2025 = 1518.00;
export const TETO_INSS_2025 = 8157.41;
export const SALARIO_MINIMO_2026 = 1621.00;
export const TETO_INSS_2026 = 8475.55;
// Decreto nº 13.219, de 23/12/2026.
export const SALARIO_MINIMO_2027 = 1743.00;
export const ALIQUOTA_INSS_PROLABORE = 0.11;

export const TABELA_IRPF_2025 = [
    { max: 2428.80, rate: 0, deduction: 0 },
    { max: 2826.65, rate: 0.075, deduction: 182.16 },
    { max: 3751.05, rate: 0.15, deduction: 394.16 },
    { max: 4664.68, rate: 0.225, deduction: 675.49 },
    { max: Infinity, rate: 0.275, deduction: 908.73 }
];

export const TABELA_IRPF_2026 = [
    { max: 2428.80, rate: 0, deduction: 0 },
    { max: 2826.65, rate: 0.075, deduction: 182.16 },
    { max: 3751.05, rate: 0.15, deduction: 394.16 },
    { max: 4664.68, rate: 0.225, deduction: 675.49 },
    { max: Infinity, rate: 0.275, deduction: 908.73 }
];

// 25% da faixa isenta. A lei deixa usar no lugar do INSS quando é melhor para quem recebe (Lei 9.250/1995, art. 4º, § 2º).
export const DESCONTO_SIMPLIFICADO_2026 = 607.20;

const centavos = (valor) => Math.round(valor * 100 + 1e-6) / 100;

// `anoTabela`: de que ano são o teto do INSS e a tabela de IR usados.
const getParametrosPorAno = (ano) => {
    if (ano >= 2026) {
        return {
            salarioMinimo: ano >= 2027 ? SALARIO_MINIMO_2027 : SALARIO_MINIMO_2026,
            tetoInss: TETO_INSS_2026,
            tabelaIr: TABELA_IRPF_2026,
            descontoSimplificado: DESCONTO_SIMPLIFICADO_2026,
            anoTabela: 2026
        };
    }
    return {
        salarioMinimo: SALARIO_MINIMO_2025,
        tetoInss: TETO_INSS_2025,
        tabelaIr: TABELA_IRPF_2025,
        // Os recibos de 2025 foram emitidos sem ele; fica assim para a segunda via sair igual.
        descontoSimplificado: 0,
        anoTabela: 2025
    };
};

export const getTaxParamsForYear = (ano) => getParametrosPorAno(ano);

/**
 * Formata um número para a representação de moeda brasileira (R$).
 * @param {number} valor O número a ser formatado.
 * @returns {string} O valor formatado como string.
 */
export const formatarMoeda = (valor) => {
    if (typeof valor !== 'number' || isNaN(valor)) return '0,00';
    return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/**
 * Calcula o valor da contribuição do INSS para pró-labore.
 * @param {number} baseCalculo O valor bruto do pró-labore.
 * @returns {{valor: number, aliquotaEfetiva: number}} Objeto com o valor do INSS e a alíquota efetiva.
 */
export const calcularINSS = (baseCalculo, ano = 2025) => {
    if (baseCalculo <= 0) return { valor: 0, aliquotaEfetiva: 0 };

    const { salarioMinimo, tetoInss } = getParametrosPorAno(ano);
    
    // Se o pró-labore for menor que o mínimo, o INSS incide sobre o mínimo.
    const baseContribuicaoINSS = Math.max(baseCalculo, salarioMinimo);
    
    // O valor do INSS é limitado ao teto de contribuição.
    const valorContribuicao = centavos(Math.min(baseContribuicaoINSS, tetoInss) * ALIQUOTA_INSS_PROLABORE);

    // A alíquota efetiva é sempre em relação ao valor bruto original.
    const aliquotaEfetiva = (valorContribuicao / baseCalculo) * 100;

    return { valor: valorContribuicao, aliquotaEfetiva: aliquotaEfetiva };
};

/**
 * Calcula o valor do Imposto de Renda Retido na Fonte (IRRF), em centavos.
 * Desde 2026 há uma redução até R$ 7.350,00, calculada sobre o bruto, antes do INSS (Lei 15.270/2025). Os exemplos
 * oficiais estão em scripts/verify-receipt-rules.mjs.
 * @param {number} bruto O pró-labore bruto.
 * @param {number} inss O INSS descontado.
 * @returns {{valor: number, aliquota: number}} Objeto com o valor do IR e a alíquota da faixa.
 */
export const calcularIR = (bruto, inss, ano = 2025) => {
    const { tabelaIr, descontoSimplificado } = getParametrosPorAno(ano);
    const base = bruto - Math.max(inss, descontoSimplificado);
    if (base <= 0) return { valor: 0, aliquota: 0 };

    const faixa = tabelaIr.find(({ max }) => base <= max);
    const imposto = Math.max(0, centavos(base * faixa.rate - faixa.deduction));
    const reducao = ano < 2026 || bruto > 7350 ? 0 : bruto <= 5000 ? imposto : centavos(978.62 - 0.133145 * bruto);
    return { valor: Math.max(0, centavos(imposto - reducao)), aliquota: faixa.rate * 100 };
};
