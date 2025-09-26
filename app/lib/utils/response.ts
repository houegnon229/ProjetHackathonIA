import { NextResponse } from 'next/server';
import { ApiResponse, PaginatedResponse } from '@/types';

// Fonction utilitaire pour créer des réponses API standardisées
export function createResponse<T>(
  data: T,
  status: number = 200,
  message?: string
): NextResponse<ApiResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      message,
    },
    { status }
  );
}

// Fonction utilitaire pour créer des réponses d'erreur
export function createErrorResponse(
  error: string,
  status: number = 500,
  details?: any
): NextResponse<ApiResponse> {
  return NextResponse.json(
    {
      success: false,
      error,
      ...(details && { details }),
    },
    { status }
  );
}

// Fonction utilitaire pour créer des réponses paginées
export function createPaginatedResponse<T>(
  data: T[],
  page: number,
  limit: number,
  total: number,
  message?: string
): NextResponse<PaginatedResponse<T>> {
  const totalPages = Math.ceil(total / limit);
  
  return NextResponse.json(
    {
      success: true,
      data,
      message,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    },
    { status: 200 }
  );
}

// Fonction utilitaire pour gérer les erreurs de validation
export function createValidationErrorResponse(
  errors: string[]
): NextResponse<ApiResponse> {
  return createErrorResponse(
    'Validation failed',
    400,
    { validationErrors: errors }
  );
}

// Fonction utilitaire pour gérer les erreurs de base de données
export function createDatabaseErrorResponse(
  error: any
): NextResponse<ApiResponse> {
  console.error('Database error:', error);
  return createErrorResponse(
    'Database operation failed',
    500,
    process.env.NODE_ENV === 'development' ? error : undefined
  );
}

// Fonction utilitaire pour gérer les erreurs d'authentification
export function createAuthErrorResponse(
  message: string = 'Authentication required'
): NextResponse<ApiResponse> {
  return createErrorResponse(message, 401);
}

// Fonction utilitaire pour gérer les erreurs d'autorisation
export function createForbiddenErrorResponse(
  message: string = 'Access forbidden'
): NextResponse<ApiResponse> {
  return createErrorResponse(message, 403);
}

// Fonction utilitaire pour gérer les erreurs de ressource non trouvée
export function createNotFoundErrorResponse(
  resource: string = 'Resource'
): NextResponse<ApiResponse> {
  return createErrorResponse(`${resource} not found`, 404);
}

// Fonction utilitaire pour gérer les erreurs de conflit
export function createConflictErrorResponse(
  message: string = 'Resource conflict'
): NextResponse<ApiResponse> {
  return createErrorResponse(message, 409);
}
