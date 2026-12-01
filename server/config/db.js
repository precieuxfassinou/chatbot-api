require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const path = require("path");
const { Pool } = require('pg');

// En prod, le SSL est porte par l'URL (Neon : ?sslmode=require).
// On ne force rien ici pour ne pas entrer en conflit avec la chaine de connexion.
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});


pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
});

module.exports = pool;