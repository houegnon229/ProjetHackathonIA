/**
 * Utilise OpenRouter pour faire de l'OCR via un modèle multimodal.
 * Nécessite une clé d'API OpenRouter dans process.env.OPENROUTER_API_KEY.
 * Envoie l'image en base64 dans le prompt.
 * Support multiple free models with automatic fallback.
 */

/**
 * Liste des modèles de vision gratuits disponibles sur OpenRouter
 * Ordonnés par préférence (plus performants en premier)
 */
const FREE_VISION_MODELS = [
    "google/gemini-2.0-flash-exp:free",
    "qwen/qwen2.5-vl-72b-instruct:free",
    "qwen/qwen2.5-vl-32b-instruct:free",
    "meta-llama/llama-3.2-11b-vision-instruct:free",
    "google/gemma-2-27b-it:free",
    "google/gemma-2-9b-it:free",
    "mistralai/pixtral-12b:free",
    "microsoft/phi-3.5-vision-instruct:free"
];

/**
 * Détermine si une erreur justifie une nouvelle tentative
 */
function isRetryableError(error: any): boolean {
    const message = error.message?.toLowerCase() || "";
    return message.includes("timeout") || 
           message.includes("network") || 
           message.includes("fetch failed") ||
           message.includes("econnreset") ||
           message.includes("enotfound") ||
           message.includes("500") ||
           message.includes("502") ||
           message.includes("503") ||
           message.includes("504") ||
           message.includes("429");
}

/**
 * Appel Puter.js si disponible dans l'environnement (client) via globalThis.puter.ai.img2txt
 * Aucun API key requis. Retourne le texte OCR ou lève une erreur.
 */
async function tryOcrWithPuterJs(buffer: Buffer): Promise<string> {
    const startTime = Date.now();
    const g: any = globalThis as any;
    const puterFn = g?.puter?.ai?.img2txt;
    if (typeof puterFn !== 'function') {
        throw new Error("Puter.js non disponible dans cet environnement");
    }

    const base64 = buffer.toString("base64");
    const mimeType = detectMimeType(buffer);
    const dataUrl = `data:${mimeType};base64,${base64}`;

    // Timeout de sécurité 45s
    const timeoutMs = 45000;
    const timeoutPromise = new Promise<string>((_, reject) => {
        const id = setTimeout(() => {
            clearTimeout(id);
            reject(new Error("Puter.js timeout"));
        }, timeoutMs);
    });

    const callPromise = (async () => {
        const text: any = await puterFn(dataUrl);
        if (typeof text !== 'string' || text.trim().length === 0) {
            throw new Error("Puter.js - pas de contenu texte");
        }
        return text.trim();
    })();

    const clean = await Promise.race([callPromise, timeoutPromise]);
    const duration = Date.now() - startTime;
    console.log(`[OCR][Puter.js] Succès: ${clean.length} caractères en ${duration}ms`);
    return clean;
}

/**
 * Retourne une prévisualisation sûre (string) d'un objet JSON pour les logs
 */
function previewJSON(obj: any, limit: number = 400): string {
    try {
        if (typeof obj === 'string') {
            return obj.substring(0, limit) + (obj.length > limit ? '...' : '');
        }
        const s = JSON.stringify(obj);
        if (typeof s === 'string') {
            return s.substring(0, limit) + (s.length > limit ? '...' : '');
        }
        return String(obj);
    } catch {
        try {
            const s = String(obj);
            return s.substring(0, limit) + (s.length > limit ? '...' : '');
        } catch {
            return '[unserializable]';
        }
    }
}

/**
 * Appel Optiic via SDK (si installé). Utilise un import dynamique pour ne pas casser au runtime si non présent.
 */
async function tryOcrWithOptiicSdk(buffer: Buffer, apiKey: string): Promise<string> {
    const startTime = Date.now();
    if (!apiKey) throw new Error("OPTIIC_API_KEY manquant");

    const base64 = buffer.toString("base64");
    const mimeType = detectMimeType(buffer);
    const dataUrl = `data:${mimeType};base64,${base64}`;

    let sdk: any;
    try {
        sdk = await import('optiic');
    } catch (e: any) {
        throw new Error("Optiic SDK non installé (npm install optiic)");
    }

    // Essayer plusieurs formes d'API possibles sans types officiels
    const tryParsers = async (): Promise<any> => {
        // 1) default export function
        if (typeof sdk?.default === 'function') {
            try {
                return await sdk.default({ apiKey, data: dataUrl });
            } catch {}
        }
        // 2) named function ocr
        if (typeof sdk?.ocr === 'function') {
            try {
                return await sdk.ocr({ apiKey, data: dataUrl });
            } catch {}
        }
        // 3) class Optiic with .ocr
        if (typeof sdk?.Optiic === 'function') {
            try {
                const client = new sdk.Optiic(apiKey);
                if (typeof client?.ocr === 'function') {
                    try {
                        return await client.ocr({ data: dataUrl });
                    } catch {}
                }
            } catch {}
        }
        // 4) other common names
        if (typeof sdk?.Client === 'function') {
            try {
                const client = new sdk.Client({ apiKey });
                if (typeof client?.ocr === 'function') {
                    return await client.ocr({ data: dataUrl });
                }
            } catch {}
        }
        throw new Error("Aucune méthode compatible trouvée dans le SDK Optiic");
    };

    const json = await tryParsers();

    // Parsing robuste comme pour l'API HTTP
    const candidates: Array<any> = [
        json?.text,
        json?.data?.text,
        json?.result?.text,
        Array.isArray(json?.results) ? json.results.map((r: any) => r?.text).filter(Boolean).join("\n") : null,
        Array.isArray(json?.predictions) ? json.predictions.map((r: any) => r?.text).filter(Boolean).join("\n") : null,
    ];
    const text = candidates.find((v) => typeof v === 'string' && v.trim().length > 0) as string | undefined;
    if (!text) {
        console.log("[OCR][Optiic SDK] Réponse sans texte exploitable:", previewJSON(json));
        throw new Error("Optiic SDK - pas de contenu texte");
    }

    const clean = text.trim();
    if (clean === "NO_TEXT_FOUND" || clean.length === 0) {
        throw new Error("Optiic SDK - aucun texte détecté");
    }

    const duration = Date.now() - startTime;
    console.log(`[OCR][Optiic SDK] Succès: ${clean.length} caractères en ${duration}ms`);
    return clean;
}

/**
 * Appel Optiic OCR (primaire). Utilise OPTIIC_API_URL et OPTIIC_API_KEY
 * Envoie l'image en base64. Timeout et parsing robustes.
 */
async function tryOcrWithOptiic(buffer: Buffer, apiKey: string, apiUrl: string): Promise<string> {
    const startTime = Date.now();

    if (!apiUrl) {
        throw new Error("OPTIIC_API_URL manquant");
    }
    if (!apiKey) {
        throw new Error("OPTIIC_API_KEY manquant");
    }

    // Construire la charge utile attendue par Optiic
    const base64 = buffer.toString("base64");
    const mimeType = detectMimeType(buffer);
    const dataUrl = `data:${mimeType};base64,${base64}`;

    const body = {
        apiKey,
        // Plusieurs intégrations Optiic acceptent soit un "url" soit un "data" base64
        // Nous envoyons le data URI pour éviter un hébergement temporaire du fichier.
        data: dataUrl
    } as any;

    const controller = new AbortController();
    const timeout = 30000; // 30s
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
        const resp = await fetch(apiUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "User-Agent": "OCR-Service/1.0",
            },
            body: JSON.stringify(body),
            signal: controller.signal
        });

        clearTimeout(timeoutId);
        if (!resp.ok) {
            const detail = await resp.text().catch(() => "");
            if (resp.status === 401 || resp.status === 403) {
                throw new Error("Optiic authentification échouée (clé invalide ou permissions)");
            }
            if (resp.status === 429) {
                throw new Error("Optiic rate limit atteint");
            }
            if (resp.status >= 500) {
                throw new Error(`Optiic erreur serveur (${resp.status})`);
            }
            throw new Error(`Optiic HTTP ${resp.status}: ${detail || resp.statusText}`);
        }

        const json = await resp.json().catch(() => null);
        if (!json) throw new Error("Réponse Optiic invalide (JSON)");

        // Parsing robuste: plusieurs schémas possibles
        const candidates: Array<any> = [
            json?.text,
            json?.data?.text,
            json?.result?.text,
            Array.isArray(json?.results) ? json.results.map((r: any) => r?.text).filter(Boolean).join("\n") : null,
            Array.isArray(json?.predictions) ? json.predictions.map((r: any) => r?.text).filter(Boolean).join("\n") : null,
        ];

        const text = candidates.find((v) => typeof v === 'string' && v.trim().length > 0) as string | undefined;
        if (!text) {
            // Log limité pour faciliter le debug si nécessaire
            console.log("[OCR][Optiic] Réponse sans texte exploitable:", previewJSON(json));
            throw new Error("Optiic - pas de contenu texte");
        }

        const clean = text.trim();
        if (clean === "NO_TEXT_FOUND" || clean.length === 0) {
            throw new Error("Optiic - aucun texte détecté");
        }

        const duration = Date.now() - startTime;
        console.log(`[OCR][Optiic] Succès: ${clean.length} caractères en ${duration}ms`);
        return clean;
    } catch (e: any) {
        clearTimeout(timeoutId);
        throw e;
    }
}

/**
 * Détermine si une erreur indique qu'il faut essayer un autre modèle
 */
function shouldTryNextModel(error: any): boolean {
    const message = error.message?.toLowerCase() || "";
    return message.includes("model not found") ||
           message.includes("model unavailable") ||
           message.includes("model not available") ||
           message.includes("insufficient credits") ||
           message.includes("rate limit") ||
           message.includes("quota exceeded") ||
           message.includes("403") ||
           message.includes("404") ||
           message.includes("overloaded");
}

/**
 * Extrait le texte d'une réponse OpenRouter qui peut varier selon les modèles
 * Gère:
 *  - message.content en string
 *  - message.content en tableau de segments [{type: 'text', text: '...'}]
 */
function extractTextFromChoice(choice: any): string | null {
    const content = choice?.message?.content;
    if (!content) return null;
    if (typeof content === 'string') {
        return content;
    }
    if (Array.isArray(content)) {
        // Concaténer tous les segments texte
        const parts = content
            .filter((p: any) => p && (typeof p.text === 'string'))
            .map((p: any) => p.text);
        if (parts.length > 0) return parts.join('\n').trim();
    }
    // Tentative de fallback si certains modèles encodent différemment
    const maybeText = choice?.message?.content?.[0]?.text;
    if (typeof maybeText === 'string') return maybeText;
    return null;
}

/**
 * Détecte le type MIME d'une image à partir de ses premiers bytes
 */
function detectMimeType(buffer: Buffer): string {
    if (buffer.length < 4) return "image/jpeg";
    
    const header = buffer.subarray(0, 4);
    
    // PNG
    if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4E && header[3] === 0x47) {
        return "image/png";
    }
    
    // JPEG
    if (header[0] === 0xFF && header[1] === 0xD8) {
        return "image/jpeg";
    }
    
    // WebP
    if (buffer.length >= 12 && 
        buffer.subarray(8, 12).toString() === "WEBP") {
        return "image/webp";
    }
    
    return "image/jpeg"; // Fallback par défaut
}

/**
 * Essaie l'OCR avec un modèle spécifique
 */
async function tryOcrWithModel(buffer: Buffer, model: string, apiKey: string): Promise<string> {
    const startTime = Date.now();
    
    // Convertir l'image en base64
    const base64 = buffer.toString("base64");
    const mimeType = detectMimeType(buffer);
    const dataUrl = `data:${mimeType};base64,${base64}`;
    
    // Préparer le prompt pour l'OCR
    const prompt = "Extract all text from this image and return only the raw text without any comments, tags, or explanations. If no text is found, respond with 'NO_TEXT_FOUND'.";

    const body = {
        model,
        messages: [
            {
                role: "user",
                content: [
                    { type: "text", text: prompt },
                    { type: "image_url", image_url: { url: dataUrl } }
                ]
            }
        ],
        max_tokens: 4000,
        temperature: 0
    };

    // Configuration de la requête avec timeout
    const controller = new AbortController();
    const timeout = 45000; // 45 secondes pour les modèles plus lents
    const timeoutId = setTimeout(() => {
        console.log(`[OCR] Timeout atteint après ${timeout}ms pour ${model}`);
        controller.abort();
    }, timeout);

    console.log(`[OCR] Tentative avec ${model}...`);
    
    try {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json",
                "User-Agent": "OCR-Service/1.0",
                "X-Title": "OCR Processing Service"
            },
            body: JSON.stringify(body),
            signal: controller.signal
        });

        clearTimeout(timeoutId);
        
        console.log(`[OCR] ${model} - Réponse: ${response.status} ${response.statusText}`);

        if (!response.ok) {
            let errorText = "";
            try {
                errorText = await response.text();
                console.log(`[OCR] ${model} - Erreur détaillée:`, errorText);
            } catch (e) {
                console.log(`[OCR] ${model} - Impossible de lire l'erreur`);
            }
            
            // Messages d'erreur plus informatifs
            if (response.status === 401) {
                throw new Error("Clé API invalide ou expirée");
            } else if (response.status === 429) {
                throw new Error("Limite de débit atteinte");
            } else if (response.status === 403) {
                throw new Error("Modèle non autorisé ou crédits insuffisants");
            } else if (response.status === 404) {
                throw new Error("Modèle non trouvé");
            } else if (response.status >= 500) {
                throw new Error(`Erreur serveur OpenRouter (${response.status})`);
            } else {
                throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`);
            }
        }

        const data = await response.json();
        console.log(`[OCR] ${model} - Données reçues:`, JSON.stringify(data, null, 2).substring(0, 300) + "...");
        
        const text = extractTextFromChoice(data?.choices?.[0]);
        if (typeof text !== 'string') {
            console.log(`[OCR] ${model} - Format de réponse invalide:`, data);
            throw new Error("Format de réponse invalide - pas de contenu texte");
        }

        const cleanText = text.trim();
        if (cleanText === "NO_TEXT_FOUND" || cleanText.length === 0) {
            throw new Error("Aucun texte détecté dans l'image");
        }

        const duration = Date.now() - startTime;
        console.log(`[OCR] ${model} - Succès: ${cleanText.length} caractères extraits en ${duration}ms`);

        return cleanText;
        
    } finally {
        clearTimeout(timeoutId);
    }
}

export async function ocrImage(buffer: Buffer, retryCount: number = 0): Promise<string> {
    const maxRetries = 2;
    const startTime = Date.now();

    console.log(`[OCR] Tentative globale ${retryCount + 1}/${maxRetries + 1}`);
    console.log("[OCR] Buffer size:", buffer.length, "bytes");

    // Vérifier la taille du buffer
    if (buffer.length === 0) {
        throw new Error("Buffer d'image vide");
    }
    if (buffer.length > 10 * 1024 * 1024) { // 10MB limit
        throw new Error(`Image trop volumineuse: ${buffer.length} bytes`);
    }

    // 1) OpenRouter (multi-modèles)
    const openRouterKey = process.env.OPENROUTER_API_KEY || "";
    if (!openRouterKey) {
        throw new Error("OPENROUTER_API_KEY manquant");
    }
    if (openRouterKey.length < 10) {
        throw new Error("OpenRouter API key seems too short, please verify");
    }

    const errors: string[] = [];
    for (let i = 0; i < FREE_VISION_MODELS.length; i++) {
        const model = FREE_VISION_MODELS[i];
        try {
            const result = await tryOcrWithModel(buffer, model, openRouterKey);
            console.log(`[OCR] Succès avec ${model} après ${i + 1} tentative(s)`);
            return result;
        } catch (error: any) {
            const errorMsg = `${model}: ${error.message}`;
            errors.push(errorMsg);
            console.log(`[OCR] Échec avec ${model}: ${error.message}`);
            if (shouldTryNextModel(error)) continue;
            if (error.message.includes("Clé API invalide") || error.message.includes("API key")) {
                throw error;
            }
        }
        if (i < FREE_VISION_MODELS.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }

    // Backoff global si nécessaire
    if (retryCount < maxRetries) {
        const waitTime = 2000 * (retryCount + 1);
        console.log(`[OCR] Tous les modèles ont échoué, retry global dans ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return ocrImage(buffer, retryCount + 1);
    }

    const duration = Date.now() - startTime;
    const errorSummary = errors.join("; ");
    throw new Error(`OCR failed after ${retryCount + 1} attempts (${duration}ms). OpenRouter models tried: ${errorSummary}`);
}

/**
 * Fonction de diagnostic pour tester la connectivité avec OpenRouter
 */
export async function diagnosticOCR(): Promise<void> {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        console.error("[DIAGNOSTIC] ❌ Clé API manquante");
        return;
    }

    console.log("[DIAGNOSTIC] 🔍 Test de connectivité OpenRouter...");
    console.log(`[DIAGNOSTIC] API Key: ${apiKey.substring(0, 8)}...`);
    
    try {
        // Test simple avec l'API models
        const response = await fetch("https://openrouter.ai/api/v1/models", {
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "User-Agent": "OCR-Service/1.0"
            }
        });

        if (response.ok) {
            const data = await response.json();
            console.log("[DIAGNOSTIC] ✅ Connexion OpenRouter OK");
            console.log(`[DIAGNOSTIC] 📋 ${data.data?.length || 0} modèles disponibles`);
            
            // Vérifier la disponibilité des modèles gratuits configurés
            const availableModels = data.data?.map((m: any) => m.id) || [];
            console.log("[DIAGNOSTIC] 🔎 Vérification des modèles gratuits configurés:");
            FREE_VISION_MODELS.forEach((id) => {
                const ok = availableModels.includes(id);
                console.log(`  - ${ok ? '✅' : '❌'} ${id} ${ok ? 'disponible' : 'non disponible'}`);
            });
            // Astuce: afficher quelques autres modèles vision éventuellement disponibles
            const otherVision = availableModels
                .filter((id: string) => !FREE_VISION_MODELS.includes(id) && (/vl|vision|gemini|pixtral|phi|gpt-4o|llava/i).test(id))
                .slice(0, 5);
            if (otherVision.length > 0) {
                console.log("[DIAGNOSTIC] ℹ️ Autres modèles vision détectés:");
                otherVision.forEach((id: string) => console.log(`  - ${id}`));
            }
        } else {
            console.error(`[DIAGNOSTIC] ❌ Erreur HTTP ${response.status}: ${response.statusText}`);
            const errorText = await response.text().catch(() => "");
            if (errorText) console.error(`[DIAGNOSTIC] Détails: ${errorText}`);
        }
        
    } catch (error: any) {
        console.error("[DIAGNOSTIC] ❌ Erreur de connectivité:", error.message);
        
        if (error.message.includes("fetch failed")) {
            console.error("[DIAGNOSTIC] 💡 Causes possibles:");
            console.error("  - Problème de réseau/firewall");
            console.error("  - Proxy ou VPN bloquant");
            console.error("  - DNS non résolu pour openrouter.ai");
            console.error("  - Certificats SSL expirés");
        }
    }
}