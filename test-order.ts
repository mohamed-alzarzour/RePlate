import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const order = await prisma.order.findFirst({ where: { status: 'READY_FOR_PICKUP' } });
  if (order) {
    try {
      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'DELIVERED',
          actualDeliveryTime: new Date(),
          statusHistory: {
            create: {
              status: 'DELIVERED',
              changedBy: 'test',
            }
          }
        }
      });
      console.log('Success:', updated.status);
    } catch (e) {
      console.error('Error:', e);
    }
  } else {
    console.log('No order found');
  }
}
main();
