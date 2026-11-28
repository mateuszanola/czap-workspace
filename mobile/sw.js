// Recebe o aviso push e mostra a notificacao; tocar nela abre o app.
self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : { titulo: 'CZAP A.I Workspace', corpo: '' };
  e.waitUntil(self.registration.showNotification(d.titulo, { body: d.corpo, tag: d.tag, icon: '/icone-192.png', renotify: true }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then((l) => (l[0] ? l[0].focus() : clients.openWindow('/'))));
});
