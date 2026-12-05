import { randomUUID, createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getMessaging } from 'firebase-admin/messaging';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineString } from 'firebase-functions/params';
import { dataHoje, vencida } from './cobrancas.mjs';

initializeApp({ databaseURL: 'https://matutonett-default-rtdb.firebaseio.com' });
const chave = defineString('MATUTONET_VAPID_PUBLICA');
const aparelhos = getDatabase().ref('internoAlertasV1');

export const dispositivoCobranca = onCall({ maxInstances: 5 }, async ({auth, data}) => {
    if (!auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    if (data?.acao === 'chave') return { chave: chave.value() };
    const { token, acao } = data || {};
    if (!['registrar','remover'].includes(acao) || typeof token !== 'string' || token.length < 32 || token.length > 4096)
        throw new HttpsError('invalid-argument', 'Dispositivo inválido.');
    const id = createHash('sha256').update(token).digest('hex');
    const destino = aparelhos.child(id);
    const uid = auth.uid;
    if (acao === 'remover') {
        await destino.transaction(old => old?.uid === uid ? null : undefined);
        return {};
    }
    const marca = randomUUID();
    await destino.set({ uid, token, marca });
    return { marca };
});

export const resumoDiarioCobrancas = onSchedule({
    schedule: '15 8 * * *', timeZone: 'America/Sao_Paulo', maxInstances: 1,
    concurrency: 1, timeoutSeconds: 540, retryCount: 2
}, async evento => {
    const dia = dataHoje(new Date(evento.scheduleTime));
    if (dia !== dataHoje()) return;
    const dispositivos = (await aparelhos.get()).val() || {};
    const vencidos = new Map();
    let falhou = false;
    for (const [id, aparelho] of Object.entries(dispositivos)) {
        const { uid, marca, token, ultimoDia } = aparelho;
        if (ultimoDia === dia) continue;
        if (!vencidos.has(uid)) {
            const [clientes, historico] = await Promise.all(['clientes','historico'].map(p => getDatabase().ref(p).child(uid).get()));
            const hist = historico.val() || {};
            vencidos.set(uid, Object.entries(clientes.val() || {}).some(([k, c]) => vencida(c, hist[k], dia)));
        }
        if (!vencidos.get(uid)) continue;
        const destino = aparelhos.child(id);
        try {
            await getMessaging().send({ token, data: { marca, dia: String(dia) }, webpush: { headers: { TTL: '14400' } } });
            await destino.transaction(old => old?.marca === marca ? { ...old, ultimoDia: dia } : undefined);
        } catch (erro) {
            if (erro.code === 'messaging/registration-token-not-registered' || erro.code === 'messaging/invalid-registration-token')
                await destino.transaction(old => old?.marca === marca ? null : undefined);
            else falhou = true;
        }
    }
    if (falhou) throw Error('Envio incompleto. Repetir para os dispositivos pendentes.');
});
