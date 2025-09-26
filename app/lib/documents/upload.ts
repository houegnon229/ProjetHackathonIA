import { NextRequest } from 'next/server';
import { supabase } from '@/app/lib/database/supabase';
import { documentLogger } from '@/app/lib/utils/logger';
import { createErrorResponse, createResponse } from '@/app/lib/utils/response';

export async function uploadDocument(
  request: NextRequest,
  surveyId: string
): Promise<Response> {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return createErrorResponse('No file provided', 400);
    }

    // Vérifier le type de fichier
    const allowedTypes = ['image/jpeg', 'image/png', 'image/tiff', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      return createErrorResponse('Invalid file type', 400);
    }

    // Vérifier la taille du fichier (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return createErrorResponse('File too large', 400);
    }

    // Générer un nom de fichier unique
    const timestamp = Date.now();
    const fileExtension = file.name.split('.').pop();
    const fileName = `${surveyId}_${timestamp}.${fileExtension}`;

    // Upload vers Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('topographic-surveys')
      .upload(fileName, file);

    if (uploadError) {
      documentLogger.error('Upload failed', { error: uploadError });
      return createErrorResponse('Upload failed', 500);
    }

    // Sauvegarder les métadonnées en base
    const { data: documentData, error: dbError } = await supabase
      .from('documents')
      .insert({
        survey_id: surveyId,
        file_path: uploadData.path,
        file_type: file.type,
        file_size: file.size,
        metadata: {
          originalName: file.name,
          uploadedAt: new Date().toISOString(),
        },
      })
      .select()
      .single();

    if (dbError) {
      documentLogger.error('Database insert failed', { error: dbError });
      return createErrorResponse('Database operation failed', 500);
    }

    documentLogger.info('Document uploaded successfully', {
      documentId: documentData.id,
      surveyId,
      fileName,
    });

    return createResponse(documentData, 201, 'Document uploaded successfully');

  } catch (error) {
    documentLogger.error('Upload error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

export async function getDocument(documentId: string): Promise<Response> {
  try {
    const { data: document, error } = await supabase
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (error) {
      documentLogger.error('Document fetch failed', { error, documentId });
      return createErrorResponse('Document not found', 404);
    }

    return createResponse(document);

  } catch (error) {
    documentLogger.error('Get document error', { error, documentId });
    return createErrorResponse('Internal server error', 500);
  }
}

export async function deleteDocument(documentId: string): Promise<Response> {
  try {
    // Récupérer les informations du document
    const { data: document, error: fetchError } = await supabase
      .from('documents')
      .select('file_path')
      .eq('id', documentId)
      .single();

    if (fetchError) {
      documentLogger.error('Document fetch failed', { error: fetchError, documentId });
      return createErrorResponse('Document not found', 404);
    }

    // Supprimer le fichier du storage
    const { error: storageError } = await supabase.storage
      .from('topographic-surveys')
      .remove([document.file_path]);

    if (storageError) {
      documentLogger.error('Storage delete failed', { error: storageError });
      // Continue même si la suppression du storage échoue
    }

    // Supprimer l'enregistrement de la base de données
    const { error: dbError } = await supabase
      .from('documents')
      .delete()
      .eq('id', documentId);

    if (dbError) {
      documentLogger.error('Database delete failed', { error: dbError });
      return createErrorResponse('Database operation failed', 500);
    }

    documentLogger.info('Document deleted successfully', { documentId });

    return createResponse(null, 200, 'Document deleted successfully');

  } catch (error) {
    documentLogger.error('Delete document error', { error, documentId });
    return createErrorResponse('Internal server error', 500);
  }
}
