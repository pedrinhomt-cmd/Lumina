import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const bumpType = process.argv[2] // opcional: 'patch' | 'minor' | 'major'
const validBumps = new Set(['patch', 'minor', 'major'])

function run(cmd, env = process.env) {
  console.log(`\n> ${cmd}`)
  execSync(cmd, { stdio: 'inherit', env })
}

if (bumpType) {
  if (!validBumps.has(bumpType)) {
    console.error(`Tipo de versão inválido: "${bumpType}". Use: patch, minor ou major.`)
    process.exit(1)
  }
  run(`npm version ${bumpType} --no-git-tag-version`)
}

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'))
const version = pkg.version

let ghToken = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
if (!ghToken) {
  try {
    ghToken = execSync('gh auth token', { encoding: 'utf-8' }).trim()
  } catch {
    console.error(
      'Erro: GH_TOKEN não definido e GitHub CLI (gh) não autenticado. Rode "gh auth login" ou defina GH_TOKEN.'
    )
    process.exit(1)
  }
}

if (bumpType) {
  try {
    run('git add -A')
    run(`git commit -m "chore(release): v${version}"`)
    run('git push origin HEAD')
  } catch (err) {
    console.warn('Aviso ao enviar commit para o Git (prosseguindo com o build do release):', err.message)
  }
}

console.log(`\nEmpacotando e publicando Lumina v${version} no GitHub Releases...`)
run('npm run build')
run('npx electron-builder --win --publish always', {
  ...process.env,
  GH_TOKEN: ghToken
})

console.log(`\nSucesso! Lumina v${version} publicado online no GitHub Releases.`)
