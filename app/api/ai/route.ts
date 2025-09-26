import { NextRequest } from 'next/server';
import { createErrorResponse, createResponse } from '@/app/lib/utils/response';
import { aiLogger } from '@/app/lib/utils/logger';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const PYTHON_OCR_URL = process.env.PYTHON_OCR_URL || 'http://localhost:8001';

// 7 modèles ultra-performants et gratuits d'OpenRouter
const FREE_MODELS = [
  'meta-llama/llama-3.1-8b-instruct:free',
  'google/gemini-pro-1.5:free', 
  'microsoft/phi-3-medium-128k-instruct:free',
  'mistralai/mistral-7b-instruct:free',
  'openchat/openchat-3.5-1210:free',
  'nousresearch/nous-hermes-2-mixtral-8x7b-dpo:free',
  'qwen/qwen-2.5-7b-instruct:free'
];

async function queryModel(model: string, question: string, contexte?: string): Promise<string> {
  const messages = [
    {
      role: 'system',
      content: 'Tu es un expert en droit foncier béninois. Réponds en français, de façon précise et actionnable.'
    },
    {
      role: 'user', 
      content: contexte ? `${question}\n\nContexte: ${contexte}` : question
    }
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000); // 3 secondes max

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 512,
        temperature: 0.7,
        stream: true
      }),
      signal: controller.signal
    });
    
    clearTimeout(timeout);
    
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Model ${model} error ${res.status}: ${text}`);
    }

    // Handle streaming response
    if (!res.body) {
      throw new Error(`Model ${model} no response body`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';
    let done = false;

    while (!done) {
      const { value, done: doneReading } = await reader.read();
      done = doneReading;
      
      if (value) {
        const chunk = decoder.decode(value, { stream: !done });
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') {
              done = true;
              break;
            }
            
            try {
              const parsed = JSON.parse(data);
              const content = parsed?.choices?.[0]?.delta?.content;
              if (content) {
                fullResponse += content;
              }
            } catch (e) {
              // Skip invalid JSON chunks
            }
          }
        }
      }
    }

    return fullResponse.trim();
  } catch (e: any) {
    clearTimeout(timeout);
    if (e.name === 'AbortError') {
      throw new Error(`Model ${model} timeout (3s)`);
    }
    throw e;
  }
}

async function queryAllModels(question: string, contexte?: string): Promise<{model: string, response: string, error?: string}[]> {
  const promises = FREE_MODELS.map(async (model) => {
    try {
      const response = await queryModel(model, question, contexte);
      return { model, response };
    } catch (e: any) {
      return { model, response: '', error: e.message };
    }
  });
  
  return Promise.all(promises);
}

async function pythonOcrFallback(imageBuffer: Buffer): Promise<string> {
  try {
    const formData = new FormData();
    const file = new File([new Uint8Array(imageBuffer)], 'image.jpg', { type: 'image/jpeg' });
    formData.append('image', file);
    formData.append('max_new_tokens', '64');

    const res = await fetch(`${PYTHON_OCR_URL}/predict`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Python OCR error ${res.status}: ${text}`);
    }
    const data = await res.json();
    return data?.text || '';
  } catch (e) {
    aiLogger.error('Python OCR fallback failed', { error: (e as any)?.message || e });
    throw e;
  }
}

// GET /api/ai - Multi-model chat with OpenRouter
export async function GET(request: NextRequest) {
  try {
    if (!OPENROUTER_API_KEY) {
      return createErrorResponse('OPENROUTER_API_KEY missing', 400);
    }

    const { searchParams } = new URL(request.url);
    const question = searchParams.get('question');
    const contexte = searchParams.get('contexte');
    
    if (!question) {
      return createErrorResponse('Missing question parameter', 400);
    }

    aiLogger.info(`[AI] Querying ${FREE_MODELS.length} models for: ${question.substring(0, 50)}...`);
    
    const results = await queryAllModels(question, contexte || undefined);
    
    // Compter les réponses réussies
    const successful = results.filter(r => r.response && !r.error);
    const failed = results.filter(r => r.error);
    
    aiLogger.info(`[AI] Results: ${successful.length} successful, ${failed.length} failed`);
    
    // Retourner la première réponse réussie en streaming
    if (successful.length > 0) {
      const bestResponse = successful[0].response;
      
      // Return streaming response
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          // Send the response in chunks to simulate streaming
          const words = bestResponse.split(' ');
          let index = 0;
          
          const sendChunk = () => {
            if (index < words.length) {
              const chunk = words[index] + (index < words.length - 1 ? ' ' : '');
              controller.enqueue(encoder.encode(chunk));
              index++;
              setTimeout(sendChunk, 50); // 50ms delay between words
            } else {
              controller.close();
            }
          };
          
          sendChunk();
        }
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Transfer-Encoding': 'chunked',
        },
      });
    } else {
      return createErrorResponse('Tous les modèles ont échoué', 500);
    }
  } catch (error) {
    aiLogger.error('GET AI error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// POST /api/ai - Multi-model chat with OpenRouter
export async function POST(req: NextRequest) {
  try {
    if (!OPENROUTER_API_KEY) {
      return createErrorResponse('OPENROUTER_API_KEY missing', 400);
    }

    const body = await req.json();
    const { question, contexte } = body;
    
    if (!question) {
      return createErrorResponse('Missing question parameter', 400);
    }

    aiLogger.info(`[AI] POST querying ${FREE_MODELS.length} models for: ${question.substring(0, 50)}...`);
    
    const results = await queryAllModels(question, contexte);
    
    // Compter les réponses réussies
    const successful = results.filter(r => r.response && !r.error);
    const failed = results.filter(r => r.error);
    
    aiLogger.info(`[AI] Results: ${successful.length} successful, ${failed.length} failed`);
    
    // Retourner la première réponse réussie en streaming
    if (successful.length > 0) {
      const bestResponse = successful[0].response;
      
      // Return streaming response
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          // Send the response in chunks to simulate streaming
          const words = bestResponse.split(' ');
          let index = 0;
          
          const sendChunk = () => {
            if (index < words.length) {
              const chunk = words[index] + (index < words.length - 1 ? ' ' : '');
              controller.enqueue(encoder.encode(chunk));
              index++;
              setTimeout(sendChunk, 50); // 50ms delay between words
            } else {
              controller.close();
            }
          };
          
          sendChunk();
        }
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Transfer-Encoding': 'chunked',
        },
      });
    } else {
      return createErrorResponse('Tous les modèles ont échoué', 500);
    }
  } catch (e: any) {
    aiLogger.error('POST AI error', { error: e });
    return createErrorResponse('Internal server error', 500);
  }
}