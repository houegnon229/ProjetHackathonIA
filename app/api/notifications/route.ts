import { NextRequest } from 'next/server';
import { createErrorResponse, createResponse } from '@/app/lib/utils/response';
import { notificationLogger } from '@/app/lib/utils/logger';
import { supabase } from '@/app/lib/database/supabase';

// GET /api/notifications - Récupérer les notifications
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const type = searchParams.get('type');
    const unreadOnly = searchParams.get('unreadOnly') === 'true';

    if (!userId) {
      return createErrorResponse('Missing userId parameter', 400);
    }

    let query = supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId);

    if (type) {
      query = query.eq('type', type);
    }

    if (unreadOnly) {
      query = query.eq('read', false);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      notificationLogger.error('Failed to fetch notifications', { error, userId });
      return createErrorResponse('Failed to fetch notifications', 500);
    }

    return createResponse(data, 200, 'Notifications retrieved successfully');

  } catch (error) {
    notificationLogger.error('GET notifications error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// POST /api/notifications - Créer une notification
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, type, title, message, data: notificationData } = body;

    if (!userId || !type || !title || !message) {
      return createErrorResponse('Missing required parameters: userId, type, title, message', 400);
    }

    const { data, error } = await supabase
      .from('notifications')
      .insert({
        user_id: userId,
        type,
        title,
        message,
        data: notificationData || {},
        read: false,
      })
      .select()
      .single();

    if (error) {
      notificationLogger.error('Failed to create notification', { error, userId });
      return createErrorResponse('Failed to create notification', 500);
    }

    notificationLogger.info('Notification created successfully', { notificationId: data.id, userId });
    return createResponse(data, 201, 'Notification created successfully');

  } catch (error) {
    notificationLogger.error('POST notifications error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// PUT /api/notifications - Marquer une notification comme lue
export async function PUT(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const notificationId = searchParams.get('notificationId');
    const userId = searchParams.get('userId');

    if (!notificationId) {
      return createErrorResponse('Missing notificationId parameter', 400);
    }

    let query = supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', notificationId);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query.select().single();

    if (error) {
      notificationLogger.error('Failed to update notification', { error, notificationId });
      return createErrorResponse('Failed to update notification', 500);
    }

    return createResponse(data, 200, 'Notification marked as read');

  } catch (error) {
    notificationLogger.error('PUT notifications error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}

// DELETE /api/notifications - Supprimer une notification
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const notificationId = searchParams.get('notificationId');
    const userId = searchParams.get('userId');

    if (!notificationId) {
      return createErrorResponse('Missing notificationId parameter', 400);
    }

    let query = supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { error } = await query;

    if (error) {
      notificationLogger.error('Failed to delete notification', { error, notificationId });
      return createErrorResponse('Failed to delete notification', 500);
    }

    notificationLogger.info('Notification deleted successfully', { notificationId });
    return createResponse(null, 200, 'Notification deleted successfully');

  } catch (error) {
    notificationLogger.error('DELETE notifications error', { error });
    return createErrorResponse('Internal server error', 500);
  }
}
