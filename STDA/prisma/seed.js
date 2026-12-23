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

  const adminPassword = await bcrypt.hash('admin123', 12)
  const teacherPassword = await bcrypt.hash('teacher123', 12)
  const studentPassword = await bcrypt.hash('student123', 12)
  const nursePassword = await bcrypt.hash('nurse123', 12)
  const libraryPassword = await bcrypt.hash('library123', 12)

  const nurseDest = await prisma.destination.upsert({
    where: { name: 'Nurse' },
    update: {},
    create: { name: 'Nurse', room: 'N-100', capacity: 3, maxVisitMin: 15, isOpen: true },
  })
  const libraryDest = await prisma.destination.upsert({
    where: { name: 'Library' },
    update: {},
    create: { name: 'Library', room: 'L-200', capacity: 6, maxVisitMin: 20, isOpen: true },
  })
  const counselorDest = await prisma.destination.upsert({
    where: { name: 'Counselor' },
    update: {},
    create: { name: 'Counselor', room: 'C-110', capacity: 2, maxVisitMin: 20, isOpen: true },
  })
  const officeDest = await prisma.destination.upsert({
    where: { name: 'Main Office' },
    update: {},
    create: { name: 'Main Office', room: 'M-001', capacity: 4, maxVisitMin: 10, isOpen: true },
  })

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: { name: 'Principal Admin', email: 'admin@example.com', password: adminPassword, role: 'admin' },
  })

  const teacher = await prisma.user.upsert({
    where: { email: 'teacher@example.com' },
    update: { room: '101' },
    create: { name: 'Ms. Rivera', email: 'teacher@example.com', password: teacherPassword, role: 'teacher', room: '101' },
  })

  await prisma.user.upsert({
    where: { email: 'teacher2@example.com' },
    update: { room: '204' },
    create: { name: 'Mr. Chen', email: 'teacher2@example.com', password: teacherPassword, role: 'teacher', room: '204' },
  })

  await prisma.user.upsert({
    where: { email: 'nurse@example.com' },
    update: { destinationId: nurseDest.id },
    create: {
      name: 'Nurse Taylor',
      email: 'nurse@example.com',
      password: nursePassword,
      role: 'destination',
      destinationId: nurseDest.id,
    },
  })

  await prisma.user.upsert({
    where: { email: 'library@example.com' },
    update: { destinationId: libraryDest.id },
    create: {
      name: 'Librarian Park',
      email: 'library@example.com',
      password: libraryPassword,
      role: 'destination',
      destinationId: libraryDest.id,
    },
  })

  const student1 = await prisma.user.upsert({
    where: { email: 'student@example.com' },
    update: { teacherId: teacher.id },
    create: {
      name: 'Alex Morgan',
      email: 'student@example.com',
      password: studentPassword,
      role: 'student',
      grade: '10th',
      teacherId: teacher.id,
    },
  })

  const student2 = await prisma.user.upsert({
    where: { email: 'maya@example.com' },
    update: { teacherId: teacher.id },
    create: {
      name: 'Maya Patel',
      email: 'maya@example.com',
      password: studentPassword,
      role: 'student',
      grade: '11th',
      teacherId: teacher.id,
    },
  })

  const student3 = await prisma.user.upsert({
    where: { email: 'jordan@example.com' },
    update: { teacherId: teacher.id },
    create: {
      name: 'Jordan Lee',
      email: 'jordan@example.com',
      password: studentPassword,
      role: 'student',
      grade: '9th',
      teacherId: teacher.id,
      isOnHold: true,
      holdReason: 'Missed destination check-in twice',
      holdAt: minutesAgo(110),
      holdById: admin.id,
    },
  })

  const student4 = await prisma.user.upsert({
    where: { email: 'sam@example.com' },
    update: { teacherId: teacher.id },
    create: {
      name: 'Sam Brooks',
      email: 'sam@example.com',
      password: studentPassword,
      role: 'student',
      grade: '12th',
      teacherId: teacher.id,
    },
  })

  const seedPasses = [
    {
      id: 'stda-pass-1',
      studentId: student1.id,
      teacherId: teacher.id,
      destinationId: libraryDest.id,
      fromRoom: '101',
      notes: 'Checking out research book',
      status: 'pending',
      createdAt: minutesAgo(2),
    },
    {
      id: 'stda-pass-2',
      studentId: student2.id,
      teacherId: teacher.id,
      destinationId: nurseDest.id,
      fromRoom: '101',
      notes: 'Scraped knee in gym',
      status: 'in_transit_out',
      createdAt: minutesAgo(7),
      approvedAt: minutesAgo(5), // Overdue transit alert (>3 min)!
    },
    {
      id: 'stda-pass-3',
      studentId: student4.id,
      teacherId: teacher.id,
      destinationId: nurseDest.id,
      fromRoom: '101',
      notes: 'Daily medication',
      status: 'at_destination',
      createdAt: minutesAgo(14),
      approvedAt: minutesAgo(12),
      arrivedAt: minutesAgo(10),
    },
    {
      id: 'stda-pass-4',
      studentId: student1.id,
      teacherId: teacher.id,
      destinationId: counselorDest.id,
      fromRoom: '101',
      notes: 'College transcript request',
      destinationNote: 'Forms signed — returning directly',
      status: 'returned',
      createdAt: minutesAgo(90),
      approvedAt: minutesAgo(88),
      arrivedAt: minutesAgo(86),
      departedDestAt: minutesAgo(75),
      returnedAt: minutesAgo(73),
    },
    {
      id: 'stda-pass-5',
      studentId: student2.id,
      teacherId: teacher.id,
      destinationId: officeDest.id,
      fromRoom: '101',
      notes: 'Pick up parent drop-off',
      destinationNote: 'Picked up folder',
      status: 'returned',
      createdAt: minutesAgo(180),
      approvedAt: minutesAgo(178),
      arrivedAt: minutesAgo(176),
      departedDestAt: minutesAgo(171),
      returnedAt: minutesAgo(169),
    },
  ]

  for (const p of seedPasses) {
    await prisma.pass.upsert({ where: { id: p.id }, update: {}, create: p })
  }

  await prisma.auditLog.upsert({
    where: { id: 'stda-audit-1' },
    update: {},
    create: {
      id: 'stda-audit-1',
      action: 'hold_placed',
      actorId: admin.id,
      targetId: student3.id,
      details: 'Placed Jordan Lee on hold: Missed destination check-in twice',
      createdAt: minutesAgo(110),
    },
  })

  console.log('STDA seed complete: 4 destinations, admin, 2 teachers, 2 destination staff, 4 students, 5 passes.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
