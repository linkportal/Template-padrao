// Watchdog central: monitora VARIOS projetos de uma vez (projects.json,
// nome -> porta), como o watchdog que ja roda na maquina do Renato.
// A cada 30s: testa GET /api/health de cada projeto (pega app travado
// com a porta aberta, nao so porta fechada) e reinicia pelo PM2 se cair.
const { exec } = require('child_process')
const fs = require('fs')
const path = require('path')

const intervaloMs = 30_000
const log = path.join(__dirname, 'watchdog.log')
const arquivoProjetos = path.join(__dirname, 'projects.json')

function registrar(msg) {
  const linha = `[${new Date().toISOString()}] ${msg}\n`
  fs.appendFileSync(log, linha)
  console.log(linha.trim())
}

function carregarProjetos() {
  try {
    return JSON.parse(fs.readFileSync(arquivoProjetos, 'utf-8')).projects || {}
  } catch {
    // Sem projects.json: monitora so este app, na porta padrao.
    return { 'template-padrao': { port: process.env.PORT || 3400 } }
  }
}

async function verificarProjeto(nome, porta) {
  try {
    const r = await fetch(`http://localhost:${porta}/api/health`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) throw new Error('health ' + r.status)
  } catch (e) {
    registrar(`${nome} (porta ${porta}) sem resposta: ${e.message}. Reiniciando...`)
    exec(`pm2 restart ${nome}`, (erro) => {
      registrar(erro ? `Falha ao reiniciar ${nome}: ${erro.message}` : `${nome} reiniciado.`)
    })
  }
}

async function verificar() {
  for (const [nome, cfg] of Object.entries(carregarProjetos())) {
    if (cfg.port) await verificarProjeto(nome, cfg.port)
  }
}

registrar(`Watchdog iniciado (a cada ${intervaloMs / 1000}s, projetos de projects.json).`)
verificar()
setInterval(verificar, intervaloMs)
