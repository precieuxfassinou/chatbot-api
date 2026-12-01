const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

// Front (Vercel) et API (Railway) sont sur des domaines différents :
// en prod le cookie doit être SameSite=None + Secure pour être envoyé.
const isProd = process.env.NODE_ENV === 'production';
const cookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
};


async function register(req, res) {

    const { firstname, lastname, email, password } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await pool.query(
            'INSERT INTO users (firstname, lastname, email, password) VALUES ($1, $2, $3, $4) RETURNING id',
            [firstname, lastname, email, hashedPassword]
        );

        const userId = result.rows[0].id;
        const accessToken = jwt.sign(
            { id: userId },
            process.env.JWT_ACCESS_SECRET,
            { expiresIn: '15m' }
        );

        const refreshToken = jwt.sign(
            { id: userId },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: '7d' }
        );

        res.cookie('refreshToken', refreshToken, {
            ...cookieOptions,
            maxAge: 7 * 24 * 60 * 60 * 1000
        });

        res.status(201).json({ accessToken });

    } catch (error) {
        console.error('auth erreur:', error.message);
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Email déjà utilisé' });
        }
        res.status(500).json({ error: 'Erreur serveur' });
    }
}

async function login(req, res) {
    const { email, password } = req.body;

    try {
        const result = await pool.query('SELECT id, password FROM users WHERE email = $1', [email]);

        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
        }

        const user = result.rows[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
        }

        const accessToken = jwt.sign(
            { id: user.id },
            process.env.JWT_ACCESS_SECRET,
            { expiresIn: '15m' }
        );
        const refreshToken = jwt.sign(
            { id: user.id },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: '7d' }
        );
        res.cookie('refreshToken', refreshToken, {
            ...cookieOptions,
            maxAge: 7 * 24 * 60 * 60 * 1000
        });
        res.status(200).json({ accessToken });

    } catch (error) {
        console.error('auth erreur:', error.message);
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Email ou mot de passe incorrect' });
        }
        res.status(500).json({ error: 'Erreur serveur' });
    }
}

async function getProfile(req, res) {
    const result = await pool.query(
        'SELECT id, firstname, lastname, email, role FROM users WHERE id = $1',
        [req.user.id]
    );
    res.json(result.rows[0]);
}

async function refreshToken(req, res) {
    const refreshToken = req.cookies.refreshToken;

    try {
        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        const accessToken = jwt.sign(
            { id: decoded.id },
            process.env.JWT_ACCESS_SECRET,
            { expiresIn: '15m' }
        );
        res.status(200).json({ accessToken });
    } catch (error) {
        res.status(401).json({ error: 'Invalid refresh token' });
    }
}

async function logout(req, res) {
    res.clearCookie('refreshToken', cookieOptions);
    res.status(200).json({ message: 'Déconnecté avec succès' });
}

async function setupAdmin(req, res) {
    const { secret, email, password, firstname, lastname } = req.body;

    // 1. Vérifier le secret
    if (secret !== process.env.SETUP_SECRET) {
        return res.status(403).json({ error: 'Secret invalide' });
    }

    try {
        // 2. Vérifier qu'aucun admin n'existe déjà
        const existing = await pool.query(
            "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
        );
        if (existing.rows.length > 0) {
            return res.status(409).json({ error: 'Un admin existe déjà' });
        }

        // 3. Email fourni sans password → promouvoir un user existant
        if (email && !password) {
            const promoted = await pool.query(
                "UPDATE users SET role = 'admin' WHERE email = $1 RETURNING id, email, role",
                [email]
            );
            if (promoted.rows.length === 0) {
                return res.status(404).json({ error: 'Utilisateur introuvable' });
            }
            return res.json({ message: 'Utilisateur promu admin', user: promoted.rows[0] });
        }

        // 4. Créer un nouvel admin
        if (!email || !password || !firstname || !lastname) {
            return res.status(400).json({ error: 'Champs manquants : email, password, firstname, lastname' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await pool.query(
            "INSERT INTO users (firstname, lastname, email, password, role) VALUES ($1, $2, $3, $4, 'admin') RETURNING id, email, role",
            [firstname, lastname, email, hashedPassword]
        );

        res.status(201).json({ message: 'Admin créé', user: result.rows[0] });

    } catch (error) {
        console.error('auth erreur:', error.message);
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Email déjà utilisé' });
        }
        res.status(500).json({ error: 'Erreur serveur' });
    }
}

module.exports = { register, login, refreshToken, logout, getProfile, setupAdmin };