const pool = require('./db');

async function migrate() {
    // La base Neon peut etre en veille : la 1re connexion peut echouer pendant son reveil
    for (let attempt = 1; attempt <= 5; attempt++) {
        try {
            await runMigration();
            return true;
        } catch (error) {
            console.error(`Migration tentative ${attempt}/5 echouee:`, error.message);
            if (attempt < 5) await new Promise((r) => setTimeout(r, attempt * 1500));
        }
    }
    console.error('Migration failed apres 5 tentatives');
    return false;
}

async function runMigration() {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            firstname VARCHAR(255) NOT NULL,
            lastname VARCHAR(255) NOT NULL,
            email VARCHAR(255) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT NOW()
            );
            CREATE TABLE IF NOT EXISTS conversations (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            created_at TIMESTAMP DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS messages (
            id SERIAL PRIMARY KEY,
            conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
            sender varchar(50) NOT NULL CHECK (sender IN ('user', 'bot')),
            content TEXT NOT NULL,
            intention VARCHAR(70),
            created_at TIMESTAMP DEFAULT NOW()
            );

            ALTER TABLE users ADD COLUMN IF NOT EXISTS refresh_token TEXT;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'user';
            ALTER TABLE conversations ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP DEFAULT NOW();        `);
        console.log('Migration completed successfully');
}

if (require.main === module) {
    migrate().then(() => pool.end());
}

module.exports = migrate;