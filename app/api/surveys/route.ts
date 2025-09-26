import { NextRequest } from 'next/server';
import { createErrorResponse, createResponse, createPaginatedResponse } from '@/app/lib/utils/response';
import { documentLogger } from '@/app/lib/utils/logger';
import { supabase } from '@/app/lib/database/supabase';
import { validateData, paginationSchema } from '@/app/lib/utils/validation';

// GET /api/surveys - Récupérer les levées topographiques
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId');
    const status = searchParams.get('status');
    const surveyorId = searchParams.get('surveyorId');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');

    if (surveyId) {
      // Récupérer une levée spécifique
      const { data, error } = await supabase
        .from('topographic_surveys')
        .select(`
          *,
          parcels (
            id,
            parcel_number,
            commune,
            arrondissement
          ),
          documents (
            id,
            file_path,
            file_type,
            file_size,
            created_at
          )
        `)
        .eq('id', surveyId)
        .single();

      if (error) {
        documentLogger.error('Failed to fetch survey', { error, surveyId });
        return createErrorResponse('Survey not found', 404);
      }

      return createResponse(data);
    }

    // Récupérer la liste des levées
    let query = supabase
      .from('topographic_surveys')
      .select(`
        *,
        parcels (
          id,
          parcel_number,
          commune,
          arrondissement
        )
      `);

    if (status) {
      query = query.eq('status', status);
    }

    if (surveyorId) {
      query = query.eq('surveyor_id', surveyorId);
    }

    const offset = (page - 1) * limit;
    const { data, error, count } = await query
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      documentLogger.error('Failed to fetch surveys', { error });
      return createErrorResponse('Failed to fetch surveys', 500);
    }

    return createPaginatedResponse(data, page, limit, count || 0, 'Surveys retrieved successfully');

  } catch (error) {
    documentLogger.error('GET surveys error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// POST /api/surveys - Créer une nouvelle levée topographique
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { surveyNumber, parcelId, surveyorId, surveyDate, accuracyM } = body;

    if (!surveyNumber || !parcelId || !surveyorId || !surveyDate) {
      return createErrorResponse('Missing required parameters: surveyNumber, parcelId, surveyorId, surveyDate', 400);
    }

    const { data, error } = await supabase
      .from('topographic_surveys')
      .insert({
        survey_number: surveyNumber,
        parcel_id: parcelId,
        surveyor_id: surveyorId,
        survey_date: surveyDate,
        accuracy_m: accuracyM || null,
        status: 'pending',
      })
      .select(`
        *,
        parcels (
          id,
          parcel_number,
          commune,
          arrondissement
        )
      `)
      .single();

    if (error) {
      documentLogger.error('Failed to create survey', { error });
      return createErrorResponse('Failed to create survey', 500);
    }

    documentLogger.info('Survey created successfully', { surveyId: data.id });
    return createResponse(data, 201, 'Survey created successfully');

  } catch (error) {
    documentLogger.error('POST surveys error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// PUT /api/surveys - Mettre à jour une levée topographique
export async function PUT(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId');

    if (!surveyId) {
      return createErrorResponse('Missing surveyId parameter', 400);
    }

    const body = await request.json();
    const { status, geometry, accuracyM, surveyDate } = body;

    const updateData: any = {};
    if (status) updateData.status = status;
    if (geometry) updateData.geometry = geometry;
    if (accuracyM !== undefined) updateData.accuracy_m = accuracyM;
    if (surveyDate) updateData.survey_date = surveyDate;

    const { data, error } = await supabase
      .from('topographic_surveys')
      .update(updateData)
      .eq('id', surveyId)
      .select(`
        *,
        parcels (
          id,
          parcel_number,
          commune,
          arrondissement
        )
      `)
      .single();

    if (error) {
      documentLogger.error('Failed to update survey', { error, surveyId });
      return createErrorResponse('Failed to update survey', 500);
    }

    documentLogger.info('Survey updated successfully', { surveyId });
    return createResponse(data, 200, 'Survey updated successfully');

  } catch (error) {
    documentLogger.error('PUT surveys error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// DELETE /api/surveys - Supprimer une levée topographique
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surveyId = searchParams.get('surveyId');

    if (!surveyId) {
      return createErrorResponse('Missing surveyId parameter', 400);
    }

    // Supprimer les documents associés
    const { error: documentsError } = await supabase
      .from('documents')
      .delete()
      .eq('survey_id', surveyId);

    if (documentsError) {
      documentLogger.error('Failed to delete associated documents', { error: documentsError, surveyId });
    }

    // Supprimer les données extraites associées
    const { error: extractedDataError } = await supabase
      .from('extracted_data')
      .delete()
      .eq('survey_id', surveyId);

    if (extractedDataError) {
      documentLogger.error('Failed to delete associated extracted data', { error: extractedDataError, surveyId });
    }

    // Supprimer la levée
    const { error } = await supabase
      .from('topographic_surveys')
      .delete()
      .eq('id', surveyId);

    if (error) {
      documentLogger.error('Failed to delete survey', { error, surveyId });
      return createErrorResponse('Failed to delete survey', 500);
    }

    documentLogger.info('Survey deleted successfully', { surveyId });
    return createResponse(null, 200, 'Survey deleted successfully');

  } catch (error) {
    documentLogger.error('DELETE surveys error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}
