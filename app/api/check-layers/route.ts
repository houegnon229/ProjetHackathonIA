import { NextRequest } from 'next/server';
import { createErrorResponse, createResponse } from '@/app/lib/utils/response';
import { checkLayers } from '@/app/lib/cartography/intersectLayers';
import type { WgsCorner } from '@/app/types';

// POST /api/check-layers
// Body JSON: { corners: [{ lat, lon }, ...] }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const corners = body?.corners as WgsCorner[] | undefined;
    if (!corners || !Array.isArray(corners) || corners.length < 3) {
      return createErrorResponse('Invalid corners: provide at least 3 WGS84 points', 400);
    }
    const result = checkLayers(corners);
    return createResponse(result, 200, 'Layer intersection computed');
  } catch (error) {
    return createErrorResponse('Invalid JSON body', 400);
  }
}


