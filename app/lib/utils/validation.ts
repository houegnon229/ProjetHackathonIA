import { z } from 'zod';

// Schémas de validation pour les documents
export const documentUploadSchema = z.object({
  surveyId: z.string().uuid('Invalid survey ID'),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const documentInfoSchema = z.object({
  id: z.string().uuid(),
  surveyId: z.string().uuid(),
  filePath: z.string().min(1),
  fileType: z.string().min(1),
  fileSize: z.number().positive(),
  metadata: z.record(z.string(), z.any()),
  createdAt: z.string().datetime(),
});

// Schémas de validation pour la cartographie
export const geoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const geoPolygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.array(z.number()))),
});

export const parcelInfoSchema = z.object({
  id: z.string().uuid(),
  parcelNumber: z.string().min(1),
  geometry: geoPolygonSchema,
  areaM2: z.number().positive(),
  commune: z.string().min(1),
  arrondissement: z.string().min(1),
  createdAt: z.string().datetime(),
});

// Schémas de validation pour l'IA
export const extractedDataSchema = z.object({
  id: z.string().uuid(),
  surveyId: z.string().uuid(),
  dataType: z.enum(['coordinates', 'text', 'measurements', 'boundaries']),
  extractedValue: z.any(),
  confidenceScore: z.number().min(0).max(1),
  createdAt: z.string().datetime(),
});

export const ocrResultSchema = z.object({
  text: z.string(),
  confidence: z.number().min(0).max(1),
  boundingBox: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }).optional(),
});

// Schémas de validation pour le chatbot
export const chatMessageSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1),
  timestamp: z.string().datetime(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const chatSessionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().min(1),
  messages: z.array(chatMessageSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// Schémas de validation pour les notifications
export const notificationSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().min(1),
  type: z.enum(['email', 'push', 'in_app']),
  title: z.string().min(1),
  message: z.string().min(1),
  data: z.record(z.string(), z.any()).optional(),
  read: z.boolean(),
  createdAt: z.string().datetime(),
});

// Schémas de validation pour les paramètres de pagination
export const paginationSchema = z.object({
  page: z.number().positive().optional().default(1),
  limit: z.number().positive().max(100).optional().default(10),
  offset: z.number().nonnegative().optional(),
});

// Fonction utilitaire pour valider les données
export function validateData<T>(schema: z.ZodSchema<T>, data: unknown): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(`Validation error: ${error.issues.map(e => e.message).join(', ')}`);
    }
    throw error;
  }
}

// Fonction utilitaire pour valider les paramètres de requête
export function validateQueryParams(params: URLSearchParams, schema: z.ZodSchema<any>) {
  const queryObject = Object.fromEntries(params.entries());
  return validateData(schema, queryObject);
}
