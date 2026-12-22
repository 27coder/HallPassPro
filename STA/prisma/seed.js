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
  const studentPassword = await bcrypt.hash('student123', 10)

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

  const student1 = await prisma.user.upsert({
    where: { email: 'student@example.com' },
    update: { teacherId: teacher1.id, grade: '10th' },
    create: {
      name: 'Alex Morgan',
      email: 'student@example.com',
      password: studentPassword,
      role: 'student',
      grade: '10th',
      teacherId: teacher1.id,
    },
  })

  const student2 = await prisma.user.upsert({
    where: { email: 'maya@example.com' },
    update: { teacherId: teacher1.id, grade: '11th' },
    create: {
      name: 'Maya Patel',
      email: 'maya@example.com',
      password: studentPassword,
      role: 'student',
      grade: '11th',
      teacherId: teacher1.id,
    },
  })

  const student3 = await prisma.user.upsert({
    where: { email: 'jordan@example.com' },
    update: { teacherId: teacher2.id, grade: '9th' },
    create: {
      name: 'Jordan Lee',
      email: 'jordan@example.com',
      password: studentPassword,
      role: 'student',
      grade: '9th',
      teacherId: teacher2.id,
      isOnHold: true,
      holdReason: 'Repeated overdue returns this week',
      holdAt: minutesAgo(120),
      holdById: admin.id,
    },
  })

  const student4 = await prisma.user.upsert({
    where: { email: 'sam@example.com' },
    update: { teacherId: teacher2.id, grade: '12th' },
    create: {
      name: 'Sam Brooks',
      email: 'sam@example.com',
      password: studentPassword,
      role: 'student',
      grade: '12th',
      teacherId: teacher2.id,
    },
  })

  // Sample passes spanning different statuses & durations for rich insights
  const seedPasses = [
    {
      id: 'sta-pass-1',
      studentId: student1.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Library',
      notes: 'Printing AP History essay',
      status: 'pending',
      createdAt: minutesAgo(2),
    },
    {
      id: 'sta-pass-2',
      studentId: student2.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Nurse',
      notes: 'Feeling dizzy',
      status: 'approved',
      createdAt: minutesAgo(15),
      approvedAt: minutesAgo(13), // Overdue (>10 min)
    },
    {
      id: 'sta-pass-3',
      studentId: student4.id,
      teacherId: teacher2.id,
      fromRoom: '204',
      to: 'Restroom',
      notes: null,
      status: 'approved',
      createdAt: minutesAgo(5),
      approvedAt: minutesAgo(4),
    },
    {
      id: 'sta-pass-4',
      studentId: student1.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Restroom',
      notes: null,
      status: 'returned',
      createdAt: minutesAgo(95),
      approvedAt: minutesAgo(93),
      returnedAt: minutesAgo(88),
    },
    {
      id: 'sta-pass-5',
      studentId: student2.id,
      teacherId: teacher1.id,
      fromRoom: '101',
      to: 'Counselor',
      notes: 'Schedule change meeting',
      status: 'returned',
      createdAt: minutesAgo(180),
      approvedAt: minutesAgo(178),
      returnedAt: minutesAgo(162),
    },
    {
      id: 'sta-pass-6',
      studentId: student3.id,
      teacherId: teacher2.id,
      fromRoom: '204',
      to: 'Main Office',
      notes: 'Pick up lunch',
      status: 'denied',
      createdAt: minutesAgo(240),
      deniedAt: minutesAgo(238),
    },
    {
      id: 'sta-pass-7',
      studentId: student4.id,
      teacherId: teacher2.id,
      fromRoom: '204',
      to: 'Library',
      notes: 'Research book return',
      status: 'returned',
      createdAt: minutesAgo(300),
      approvedAt: minutesAgo(298),
      returnedAt: minutesAgo(291),
    },
  ]

  for (const p of seedPasses) {
    await prisma.pass.upsert({
      where: { id: p.id },
      update: {},
      create: p,
    })
  }

  await prisma.auditLog.upsert({
    where: { id: 'sta-audit-1' },
    update: {},
    create: {
      id: 'sta-audit-1',
      action: 'hold_placed',
      actorId: admin.id,
      targetId: student3.id,
      details: 'Placed Jordan Lee on hold: Repeated overdue returns this week',
      createdAt: minutesAgo(120),
    },
  })

  console.log('STA seed complete: admin, 2 teachers, 4 students (1 on hold), 7 passes.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
