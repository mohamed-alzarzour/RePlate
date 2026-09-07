import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (session?.user?.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { action, note } = await request.json(); // 'APPROVE', 'REJECT', 'REQUEST_CHANGES'
    const { id: requestId } = await params;

    const modRequest = await prisma.modificationRequest.findUnique({
      where: { id: requestId },
    });

    if (!modRequest) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    
    // Allow processing if status is PENDING or CHANGES_REQUESTED (admin might approve after requesting changes without user resubmitting? maybe not typical but ok)
    if (modRequest.status === 'APPROVED' || modRequest.status === 'REJECTED') {
         return NextResponse.json({ error: 'Request already processed' }, { status: 400 });
    }

    if (action === 'CLAIM') {
      await prisma.modificationRequest.update({
        where: { id: requestId },
        data: { assignedAdminId: session.user.id }
      });
      return NextResponse.json({ success: true, status: 'CLAIMED' });
    }

    if (action === 'REJECT') {
      if (!note) return NextResponse.json({ error: 'Reason is required for rejection' }, { status: 400 });
      await prisma.modificationRequest.update({
        where: { id: requestId },
        data: { status: 'REJECTED', adminNote: note }
      });
      
      if (modRequest.type === 'NEW_MENU_ITEM' && modRequest.relatedMenuItemId) {
          await prisma.menuItem.update({
              where: { id: modRequest.relatedMenuItemId },
              data: { approvalStatus: 'REJECTED' }
          });
      }
      
      await prisma.auditLog.create({
          data: {
              action: 'request.rejected',
              adminId: session.user.id,
              targetId: requestId,
              targetType: 'ModificationRequest',
              details: { reason: note, type: modRequest.type },
              ipAddress: request.headers.get('x-forwarded-for') || 'unknown'
          }
      });
      
      return NextResponse.json({ success: true, status: 'REJECTED' });
    }

    if (action === 'REQUEST_CHANGES') {
       if (!note) return NextResponse.json({ error: 'Feedback is required to request changes' }, { status: 400 });
       await prisma.modificationRequest.update({
        where: { id: requestId },
        data: { status: 'CHANGES_REQUESTED', adminNote: note }
      });

      await prisma.auditLog.create({
          data: {
              action: 'request.changes_requested',
              adminId: session.user.id,
              targetId: requestId,
              targetType: 'ModificationRequest',
              details: { feedback: note, type: modRequest.type },
              ipAddress: request.headers.get('x-forwarded-for') || 'unknown'
          }
      });

      return NextResponse.json({ success: true, status: 'CHANGES_REQUESTED' }); 
    }

    if (action === 'APPROVE') {
      const data = modRequest.data as any; // Cast JSON
      
      // INFO_UPDATE
      if (modRequest.type === 'INFO_UPDATE') {
        const hours = data.operatingHours;
        const mainData = { ...data };
        delete mainData.operatingHours;
        
        // Update main fields
        if (Object.keys(mainData).length > 0) {
            await prisma.restaurant.update({
                where: { id: modRequest.restaurantId },
                data: mainData
            });
        }

        // Update hours
        if (hours && Array.isArray(hours)) {
             const dayMapping: Record<string, string> = {
                'Monday': 'MONDAY', 'Tuesday': 'TUESDAY', 'Wednesday': 'WEDNESDAY',
                'Thursday': 'THURSDAY', 'Friday': 'FRIDAY', 'Saturday': 'SATURDAY', 'Sunday': 'SUNDAY',
              };
        
              for (const h of hours) {
                const dayOfWeek = dayMapping[h.day] || h.day.toUpperCase();
                await prisma.operatingHours.upsert({
                  where: { restaurantId_dayOfWeek: { restaurantId: modRequest.restaurantId, dayOfWeek: dayOfWeek as any } },
                  update: { openTime: h.openTime, closeTime: h.closeTime, isClosed: h.isClosed },
                  create: { restaurantId: modRequest.restaurantId, dayOfWeek: dayOfWeek as any, openTime: h.openTime, closeTime: h.closeTime, isClosed: h.isClosed },
                });
              }
        }
      }
      
      // NEW_MENU_ITEM or MENU_UPDATE
      if (modRequest.type === 'NEW_MENU_ITEM' && modRequest.relatedMenuItemId) {
          await prisma.menuItem.update({
              where: { id: modRequest.relatedMenuItemId },
              data: {
                  approvalStatus: 'APPROVED',
                  isVisible: true
              }
          });
      }

      await prisma.modificationRequest.update({
        where: { id: requestId },
        data: { status: 'APPROVED', adminNote: note || undefined }
      });
      
      await prisma.auditLog.create({
          data: {
              action: 'request.approved',
              adminId: session.user.id,
              targetId: requestId,
              targetType: 'ModificationRequest',
              details: { type: modRequest.type },
              ipAddress: request.headers.get('x-forwarded-for') || 'unknown'
          }
      });
      
      return NextResponse.json({ success: true, status: 'APPROVED' });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
