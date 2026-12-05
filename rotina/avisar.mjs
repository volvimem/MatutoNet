import { dataHoje, vencida } from '../functions/cobrancas.js';

const headers = {Authorization: 'Bearer ' + process.env.ACESSO_GOOGLE};
async function consultar(caminho) {
    const resposta = await fetch('https://matutonett-default-rtdb.firebaseio.com/' + caminho + '.json', {headers});
    if (!resposta.ok) throw Error('Falha ao consultar o banco (' + resposta.status + ').');
    return await resposta.json() || {};
}

const inscricoes = await consultar('alertasAparelhos');
const dia = dataHoje();
let enviados = 0, invalidos = 0, falhas = 0;
for (const [uid, aparelhos] of Object.entries(inscricoes)) {
    const id = encodeURIComponent(uid);
    const [clientes, historico] = await Promise.all([consultar('clientes/' + id), consultar('historico/' + id)]);
    if (!Object.entries(clientes).some(([k,c]) => c && vencida(c, historico[k], dia))) continue;
    if (process.env.ENVIAR !== 'true') continue;
    for (const [marca, aparelho] of Object.entries(aparelhos || {})) {
        if (!aparelho?.token) continue;
        const mensagem = {token: aparelho.token, data: {marca, dia:String(dia)}, webpush: {headers:{TTL:'14400'}}};
        const resposta = await fetch('https://fcm.googleapis.com/v1/projects/matutonett/messages:send', {
            method:'POST', headers:{...headers,'Content-Type':'application/json'}, body:JSON.stringify({message:mensagem})
        });
        if (resposta.ok) enviados++;
        else {
            const detalhe = await resposta.json().catch(() => ({}));
            if (detalhe.error?.details?.some(d => d.errorCode === 'UNREGISTERED')) invalidos++;
            else falhas++;
        }
    }
}
console.log('Envios aceitos: %d. Inscrições expiradas: %d. Falhas: %d.', enviados, invalidos, falhas);
if (falhas) process.exitCode = 1;
