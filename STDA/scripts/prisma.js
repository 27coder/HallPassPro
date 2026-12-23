// Runs a Prisma command on the database of this app, also when that is Cloud SQL.
// Run from the app folder: node scripts/prisma.js migrate deploy
const { spawn } = require('child_process')
const path = require('path')
const readline = require('readline/promises')
const { databaseTarget } = require('./db-target')
const { connectCloudSql } = require('../lib/cloud-sql')

async function main() {
  const args = process.argv.slice(2)
  if (args.length === 0) throw new Error('Usage: node scripts/prisma.js migrate deploy')

  // Prisma only shows the address on this computer, so show the real one.
  console.log(`Database: ${databaseTarget()}`)
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question(`Run "prisma ${args.join(' ')}" there? Type "yes" to confirm: `)
  rl.close()
  if (answer.trim() !== 'yes') {
    console.log('Nothing was changed.')
    return
  }

  const close = await connectCloudSql()
  try {
    process.exitCode = await new Promise((resolve, reject) => {
      const prisma = spawn(process.execPath, [require.resolve('prisma/build/index.js'), ...args], {
        cwd: path.join(__dirname, '..'),
        stdio: 'inherit',
      })
      prisma.on('error', reject)
      prisma.on('exit', (code) => resolve(code ?? 1))
    })
  } finally {
    close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
