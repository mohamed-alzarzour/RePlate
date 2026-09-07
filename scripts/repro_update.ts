
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  try {
    const user = await prisma.user.findFirst();
    if (!user) {
      console.log('No user found');
      return;
    }
    console.log('Found user:', user.id, user.email);

    console.log('Attempting update with phone: null, birthDate: null');
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        phone: null,
        birthDate: null,
      },
    });
    console.log('Update successful:', updated);

    console.log('Attempting update with phone: "123456"');
    const updated2 = await prisma.user.update({
      where: { id: user.id },
      data: {
        phone: "123456",
      },
    });
    console.log('Update 2 successful:', updated2);

  } catch (error) {
    console.error('Error reproducing issue:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
