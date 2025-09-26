// Types partagés pour l'application

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  offset?: number;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Types pour les documents
export interface DocumentUpload {
  file: File;
  surveyId: string;
  metadata?: Record<string, any>;
}

export interface DocumentInfo {
  id: string;
  surveyId: string;
  filePath: string;
  fileType: string;
  fileSize: number;
  metadata: Record<string, any>;
  createdAt: string;
}

// Types pour la cartographie
export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface ParcelInfo {
  id: string;
  parcelNumber: string;
  geometry: GeoPolygon;
  areaM2: number;
  commune: string;
  arrondissement: string;
  createdAt: string;
}

// Types pour l'IA
export interface ExtractedData {
  id: string;
  surveyId: string;
  dataType: 'coordinates' | 'text' | 'measurements' | 'boundaries';
  extractedValue: any;
  confidenceScore: number;
  createdAt: string;
}

export interface OCRResult {
  text: string;
  confidence: number;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

// Types pour le chatbot
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface ChatSession {
  id: string;
  userId: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

// Types pour les notifications
export interface Notification {
  id: string;
  userId: string;
  type: 'email' | 'push' | 'in_app';
  title: string;
  message: string;
  data?: Record<string, any>;
  read: boolean;
  createdAt: string;
}

export type Corner = { borne: string; x: number; y: number };
export type WgsCorner = { borne: string; lon: number; lat: number };