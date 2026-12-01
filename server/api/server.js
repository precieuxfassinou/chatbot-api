// Point d'entree Vercel : toutes les routes sont reecrites vers cette fonction
// (voir vercel.json). Express et Socket.io partagent le meme serveur HTTP.
const { httpServer } = require('../index');
const migrate = require('../config/migration');

// Migration idempotente (CREATE/ALTER ... IF NOT EXISTS), lancee au demarrage a froid
migrate();

// Si Vercel transmet le chemin de la fonction plutot que le chemin d'origine,
// on retire le prefixe pour qu'Express et Socket.io voient /auth, /chat, /socket.io...
const PREFIX = '/api/server';
const stripPrefix = (req) => {
  if (req.url.startsWith(PREFIX)) req.url = req.url.slice(PREFIX.length) || '/';
};
httpServer.prependListener('request', stripPrefix);
httpServer.prependListener('upgrade', stripPrefix);

module.exports = httpServer;
