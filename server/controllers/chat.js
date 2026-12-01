const pool = require('../config/db');


require("dotenv").config();

const { GoogleGenerativeAI } = require("@google/generative-ai");
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);


// 2.5 Flash n'est plus ouvert aux nouvelles cles API (404) : modeles recommandes par Google pour les nouveaux projets
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const DEFAULT_ANALYSIS = { intention: 'autre', felling: 'neutre' };
const ERROR_RESPONSE = "Désolée, je rencontre un problème technique. Pouvez-vous réessayer dans un instant ?";

async function generateWithFallback(prompt, contents = null) {
    const models = GEMINI_MODELS;
    for (const modelName of models) {
        try {
            const model = genAI.getGenerativeModel({
                model: modelName,
                systemInstruction: prompt
            });
            const result = contents
                ? await model.generateContent({ contents })
                : await model.generateContent(prompt);
            return result.response.text();
        } catch (error) {
            if (modelName !== models[models.length - 1]) {
                console.log(`${modelName} indisponible (${error.message}), tentative avec le modèle suivant...`);
                continue;
            }
            throw error;
        }
    }
}

async function analyzeMessage(message) {

    const prompt = `Analyse ce message et retourne UNIQUEMENT un JSON sans markdown avec ce format exact : {"intention": "...", "felling": "..."} Les intentions possibles : salutation, suivi_commande, paiement, remboursement, livraison, autre Les sentiments possibles : positif, neutre, negatif Message : ${message}`;
    try {
        const text = await generateWithFallback(prompt);
        const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
        const { intention, felling } = JSON.parse(json);
        return { intention: intention || DEFAULT_ANALYSIS.intention, felling: felling || DEFAULT_ANALYSIS.felling };
    } catch (error) {
        console.error('analyzeMessage erreur:', error.message);
        return { ...DEFAULT_ANALYSIS };
    }

}
async function getResponse(message, analysis, history = []) {

    const contents = history.map(msg => ({
        role: msg.sender === "user" ? "user" : "model",
        parts: [{ text: msg.content }]
    }));

    contents.push({
        role: "user",
        parts: [{ text: message }]
    });

    const prompt = "Ton nom est Stella. Tu es une assistante support client pour une entreprise e-commerce. Tu réponds toujours en français. Tu aides les clients avec leurs commandes, paiements, remboursements et livraisons. Tu es poli, concis et professionnel. Ne te présente pas à chaque message si tu l'as déjà fait.";
    let response = "";

    const askGemini = async () => {
        try {
            return await generateWithFallback(prompt, contents);
        } catch (error) {
            console.error('getResponse erreur:', error.message);
            return ERROR_RESPONSE;
        }
    };

    if (analysis.felling === "negatif") {
        return await askGemini();
    }

    else {
        if (analysis.intention === "salutation") {
            response = "Bonjour ! Comment puis-je vous aider ?";
        } else if (analysis.intention === "suivi_commande") {
            response = "Veuillez fournir votre numéro de commande pour que je puisse vous aider.";
        } else if (analysis.intention === "paiement") {
            response = "Nous acceptons : carte bancaire, mobile money (Wave, Orange Money) et virement bancaire.";
        } else if (analysis.intention === "remboursement") {
            response = "Pour un remboursement, envoyez votre numéro de commande et le motif à support@boutique.com.";
        } else if (analysis.intention === "livraison") {
            response = "La livraison prend entre 2 et 5 jours ouvrables selon votre zone.";
        } else {
            return await askGemini();
        }
    }
    return response;
}

async function getHistory(req, res) {
    const userId = req.user.id;

    // 1. récupérer les conversations
    const conversations = await pool.query(
        "SELECT * FROM conversations WHERE user_id = $1 ORDER BY created_at ASC",
        [userId]
    );

    // 2. pour chaque conversation, récupérer ses messages
    const result = await Promise.all(
        conversations.rows.map(async (conv) => {
            const messages = await pool.query(
                "SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC",
                [conv.id]
            );
            return {
                ...conv,
                messages: messages.rows
            };
        })
    );

    res.json({ history: result });
}

async function getOrCreateConversation(userId) {
    const TIMEOUT = process.env.NODE_ENV === 'production'
      ? 48 * 60 * 60 * 1000
      : 3 * 60 * 1000;

    let result = await pool.query(
        "SELECT * FROM conversations WHERE user_id = $1 AND status = 'active'",
        [userId]
    );

    if (result.rows.length === 0) {
        const newConversation = await pool.query(
            "INSERT INTO conversations (user_id, status, last_activity) VALUES ($1, 'active', NOW()) RETURNING *",
            [userId]
        );
        return { conversation: newConversation.rows[0], isNew: true };
    }

    const conversation = result.rows[0];
    const lastActivity = new Date(conversation.last_activity);
    const now = new Date();

    if (now - lastActivity > TIMEOUT) {
        await pool.query(
            "UPDATE conversations SET status = 'inactive' WHERE id = $1",
            [conversation.id]
        );
        const newConversation = await pool.query(
            "INSERT INTO conversations (user_id, status, last_activity) VALUES ($1, 'active', NOW()) RETURNING *",
            [userId]
        );
        return { conversation: newConversation.rows[0], isNew: true };
    }

    await pool.query(
        "UPDATE conversations SET last_activity = NOW() WHERE id = $1",
        [conversation.id]
    );
    return { conversation, isNew: false };
}

async function handleChat(req, res) {
    const { message } = req.body;
    const userId = req.user.id;

    if (!message || !message.trim()) {
        return res.status(400).json({ error: "Message vide" });
    }

    const { conversation } = await getOrCreateConversation(userId); // ← destructuration pour récupérer juste la conversation, pas le flag isNew

    const analysis = await analyzeMessage(message);
    const response = await getResponse(message, analysis);
    // Message utilisateur
    await pool.query(
        "INSERT INTO messages (conversation_id, sender, content) VALUES ($1, 'user', $2)",
        [conversation.id, message]
    );

    // Réponse du bot
    await pool.query(
        "INSERT INTO messages (conversation_id, sender, content, intention) VALUES ($1, 'bot', $2, $3)",
        [conversation.id, response, analysis.intention]
    );
    res.json({ response });
}

module.exports = { handleChat, getHistory, analyzeMessage, getResponse, getOrCreateConversation };