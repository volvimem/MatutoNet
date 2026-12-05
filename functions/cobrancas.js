const calendario = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function dataHoje(instante = new Date()) {
    const partes = Object.fromEntries(calendario.formatToParts(instante).map(p => [p.type, p.value]));
    return Number(partes.year + partes.month + partes.day);
}

export function diaDoMes(ano, mes, dia) {
    return Math.min(dia, new Date(Date.UTC(ano, mes, 0)).getUTCDate());
}

export function contrato(cliente, hoje) {
    const valor = String(cliente?.vencimento ?? '');
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    const dia = Number(iso ? iso[3] : valor);
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) return null;
    const ano = Number(iso ? iso[1] : cliente.anoCadastro);
    const mes = Number(iso ? iso[2] : cliente.mesCadastro);
    const conhecido = Number.isInteger(ano) && ano >= 1900 && ano <= 9999 && Number.isInteger(mes) && mes >= 1 && mes <= 12;
    if (iso && (!conhecido || dia > diaDoMes(ano, mes, dia))) return null;
    return { dia, inicio: conhecido ? ano * 100 + mes : Math.floor(hoje / 100), conhecido };
}

export function vencida(cliente, historico = {}, hoje = dataHoje()) {
    const c = contrato(cliente, hoje);
    if (!c || Number(String(cliente.pausaCobranca || '').replaceAll('-', '')) >= hoje) return null;
    const atual = Math.floor(hoje / 100);
    let inicio = c.inicio;
    if (!c.conhecido) {
        for (const [ano, meses] of Object.entries(historico || {})) {
            for (const [mes, status] of Object.entries(meses || {})) {
                if (status === 'atrasado' && /^\d{4}$/.test(ano) && +mes >= 1 && +mes <= 12) {
                    const competencia = +ano * 100 + Number(mes);
                    if (competencia < atual && competencia < inicio) inicio = competencia;
                }
            }
        }
    }
    for (let periodo = inicio; periodo <= atual; periodo += periodo % 100 === 12 ? 89 : 1) {
        const ano = Math.floor(periodo / 100), mes = periodo % 100;
        const status = historico?.[ano]?.[mes];
        if (!c.conhecido && periodo < atual && status !== 'atrasado') continue;
        const data = periodo * 100 + diaDoMes(ano, mes, c.dia);
        if (data < hoje && status !== 'pago') return data;
    }
    return null;
}

export function exibirData(data) {
    const s = String(data);
    return s.slice(6) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4);
}
