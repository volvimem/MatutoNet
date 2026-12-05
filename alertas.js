import { getDatabase, ref, set, remove } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js';
import { getMessaging, getToken, deleteToken, isSupported } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-messaging.js';

export function prepararAlertas(app, auth) {
    const botao = document.getElementById('ativarAlertas');
    const estado = document.getElementById('estadoPush');
    const banco = getDatabase(app);
    const destino = (uid, marca) => ref(banco, `alertasAparelhos/${uid}/${marca}`);
    const chave = 'matutonet.push.v1';
    const cacheKey = new URL('./push-ativo', location.href).href;
    let ocupado = false;
    function ler() {
        try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
    }
    async function atualizar(user) {
        const salvo = ler();
        const ativo = !!user && salvo?.uid === user.uid && globalThis.Notification?.permission === 'granted';
        botao.textContent = ativo ? 'Desativar notificações neste aparelho' : 'Ativar notificações neste aparelho';
        estado.textContent = '';
        if ('caches' in window) {
            const cache = await caches.open('matutonet-push-v1');
            if (ativo && auth.currentUser?.uid === salvo.uid) await cache.put(cacheKey, new Response(salvo.marca));
            else await cache.delete(cacheKey);
        }
    }
    botao.onclick = async () => {
        const uid = auth.currentUser?.uid;
        if (!uid || ocupado) return;
        ocupado = botao.disabled = true;
        try {
            if (!('Notification' in window) || !('serviceWorker' in navigator)) throw Error('Este navegador não oferece notificações push.');
            const salvo = ler();
            if (salvo?.uid === uid && Notification.permission === 'granted') {
                await remove(destino(uid, salvo.marca));
                localStorage.removeItem(chave);
                await atualizar(auth.currentUser);
                await deleteToken(getMessaging(app));
            } else {
                const config = await fetch('./push-config.json', {cache:'no-store'}).then(r => r.json());
                if (!config.vapidKey) throw Error('O agendamento ainda está em configuração. Os avisos dentro do app já estão disponíveis.');
                if (await Notification.requestPermission() !== 'granted') throw Error('Para receber alertas, permita notificações nas configurações deste site.');
                if (!(await isSupported())) throw Error('Este navegador não oferece notificações push.');
                await navigator.serviceWorker.register('./sw.js');
                const registro = await navigator.serviceWorker.ready;
                const token = await getToken(getMessaging(app), { vapidKey: config.vapidKey, serviceWorkerRegistration: registro });
                if (uid !== auth.currentUser?.uid) return;
                const marca = crypto.randomUUID();
                await set(destino(uid, marca), {token});
                if (uid !== auth.currentUser?.uid) return;
                localStorage.setItem(chave, JSON.stringify({uid, token, marca}));
                await atualizar(auth.currentUser);
                estado.textContent = 'Notificações ativadas.';
            }
        } catch (erro) {
            estado.textContent = erro.code ? 'Não foi possível configurar o envio. Confira a conexão e a configuração do Firebase.' : erro.message;
        } finally {
            ocupado = botao.disabled = false;
        }
    };
    return { atualizar };
}
