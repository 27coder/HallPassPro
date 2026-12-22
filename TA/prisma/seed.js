const bcrypt = require('bcryptjs')
const { PrismaClient } = require('@prisma/client')
const { databaseTarget } = require('../scripts/db-target')

const prisma = new PrismaClient()

function minutesAgo(mins) {
  return new Date(Date.now() - mins * 60 * 1000)
}

// The demo accounts have public passwords, so seeding must be asked for by name.
async function assertDemoDatabase() {
  if (process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Seed refused: ALLOW_DEMO_SEED is not "true".')
  }
  const target = databaseTarget()
  if (process.env.DEMO_SEED_TARGET !== target) {
    throw new Error(`Seed refused: DEMO_SEED_TARGET must be exactly "${target}" to seed that database.`)
  }
  const realUser = await prisma.user.findFirst({
    where: { NOT: { email: { endsWith: '@example.com' } } },
    select: { id: true },
  })
  if (realUser) {
    throw new Error('Seed refused: this database has a user whose email does not end in @example.com.')
  }
}

async function main() {
  await assertDemoDatabase()

  const adminPassword = await bcrypt.hash('admin123', 10)
  const teacherPassword = await bcrypt.hash('teacher123', 10)

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      name: 'Principal Admin',
      email: 'admin@example.com',
      password: adminPassword,
      role: 'admin',
    },
  })

  const teacher1 = await prisma.user.upsert({
    where: { email: 'teacher@example.com' },
    update: { room: '101' },
    create: {
      name: 'Ms. Rivera',
      email: 'teacher@example.com',
      password: teacherPassword,
      role: 'teacher',
      room: '101',
    },
  })

  const teacher2 = await prisma.user.upsert({
    where: { email: 'teacher2@example.com' },
    update: { room: '204' },
    create: {
      name: 'Mr. Chen',
      email: 'teacher2@example.com',
      password: teacherPassword,
      role: 'teacher',
      room: '204',
    },
  })

  const s1 = await prisma.student.upsert({
    where: { studentNumber: 'S-1001' },
    update: { teacherId: teacher1.id },
    create: { name: 'Alex Morgan', studentNumber: 'S-1001', grade: '10th', teacherId: teacher1.id },
  })
  const s2 = await prisma.student.upsert({
    where: { studentNumber: 'S-1002' },
    update: { teacherId: teacher1.id },
    create: { name: 'Maya Patel', studentNumber: 'S-1002', grade: '11th', teacherId: teacher1.id },
  })
  const s3 = await prisma.student.upsert({
    where: { studentNumber: 'S-1003' },
    update: { teacherId: teacher1.id },
    create: { name: 'Devon Cruz', studentNumber: 'S-1003', grade: '10th', teacherId: teacher1.id },
  })
  const s4 = await prisma.student.upsert({
    where: { studentNumber: 'S-2001' },
    update: { teacherId: teacher2.id },
    create: {
      name: 'Jordan Lee',
      studentNumber: 'S-2001',
      grade: '9th',
      teacherId: teacher2.id,
      isOnHold: true,
      holdReason: 'Escorted passes only this week',
      holdAt: minutesAgo(90),
      holdById: admin.id,
    },
  })
  const s5 = await prisma.student.upsert({
    where: { studentNumber: 'S-2002' },
    update: { teacherId: teacher2.id },
    create: { name: 'Sam Brooks', studentNumber: 'S-2002', grade: '12th', teacherId: teacher2.id },
  })

  const seedPasses = [
    {
      id: 'ta-pass-1',
      studentId: s2.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Nurse',
      notes: 'Headache — needs ice pack',
      maxDurationMin: 10,
      status: 'active',
      issuedAt: minutesAgo(14), // Overdue
    },
    {
      id: 'ta-pass-2',
      studentId: s5.id,
      teacherId: teacher2.id,
      fromRoom: '204',
      to: 'Restroom',
      notes: null,
      maxDurationMin: 7,
      status: 'active',
      issuedAt: minutesAgo(3),
    },
    {
      id: 'ta-pass-3',
      studentId: s1.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Library',
      notes: 'Returning textbooks',
      maxDurationMin: 10,
      status: 'returned',
      issuedAt: minutesAgo(105),
      returnedAt: minutesAgo(97),
    },
    {
      id: 'ta-pass-4',
      studentId: s3.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Water Fountain',
      notes: null,
      maxDurationMin: 5,
      status: 'returned',
      issuedAt: minutesAgo(150),
      returnedAt: minutesAgo(146),
    },
    {
      id: 'ta-pass-5',
      studentId: s1.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Counselor',
      notes: 'AP registration',
      maxDurationMin: 15,
      status: 'returned',
      issuedAt: minutesAgo(220),
      returnedAt: minutesAgo(206),
    },
    {
      id: 'ta-pass-6',
      studentId: s4.id,
      teacherId: teacher2.id,
      fromRoom: '204',
      to: 'Main Office',
      notes: 'Late slip check',
      maxDurationMin: 10,
      status: 'revoked',
      issuedAt: minutesAgo(260),
      overriddenById: admin.id,
      overrideReason: 'Student placed on hold',
      overriddenAt: minutesAgo(258),
    },
  ]

  for (const p of seedPasses) {
    await prisma.pass.upsert({ where: { id: p.id }, update: {}, create: p })
  }

  await prisma.auditLog.upsert({
    where: { id: 'ta-audit-1' },
    update: {},
    create: {
      id: 'ta-audit-1',
      action: 'hold_placed',
      actorId: admin.id,
      targetId: s4.id,
      details: 'Placed Jordan Lee on hold: Escorted passes only this week',
      createdAt: minutesAgo(90),
    },
  })

  console.log('TA seed complete: admin, 2 teachers, 5 roster students (1 on hold), 6 passes.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
