self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
    event.waitUntil((async () => {
        if (!event.data) return;
        const dados = event.data.json()?.data;
        const cache = await caches.open('matutonet-push-v1');
        const ativa = await cache.match(new URL('push-ativo', self.registration.scope));
        if (!ativa || await ativa.text() !== dados?.marca) return;
        const ultimo = new URL('push-ultimo-dia', self.registration.scope);
        const chave = dados.marca + '/' + dados.dia;
        const anterior = await cache.match(ultimo);
        if (anterior && await anterior.text() === chave) return;
        await self.registration.showNotification('MatutoNet • Cobranças', {
            body: 'Há mensalidades vencidas. Abra o aplicativo para conferir.',
            tag: 'matutonet-vencidos-' + dados.dia
        });
        await cache.put(ultimo, new Response(chave));
    })());
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    const url = new URL('./#vencidos', self.registration.scope);
    event.waitUntil((async () => {
        const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const janela = janelas.find(item => item.url.split('#')[0] === url.href.split('#')[0]);
        if (janela) {
            await janela.navigate(url.href);
            return janela.focus();
        }
        return self.clients.openWindow(url.href);
    })());
});
