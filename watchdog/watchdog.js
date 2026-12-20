// Watchdog: verifica /api/health a cada minuto e reinicia o app se cair.
const { exec } = require('child_process')
const fs = require('fs')
const path = require('path')

const porta = process.env.PORT || 3400
const intervaloMs = 60_000
const log = path.join(__dirname, 'watchdog.log')

function registrar(msg) {
  const linha = `[${new Date().toISOString()}] ${msg}\n`
  fs.appendFileSync(log, linha)
  console.log(linha.trim())
}

async function verificar() {
  try {
    const r = await fetch(`http://localhost:${porta}/api/health`, { signal: AbortSignal.timeout(5000) })
    if (!r.ok) throw new Error('health ' + r.status)
  } catch (e) {
    registrar(`App sem resposta na porta ${porta} (${e.message}). Reiniciando...`)
    exec('pm2 restart template-padrao || schtasks /run /tn "TemplatePadrao"', (erro) => {
      registrar(erro ? `Falha ao reiniciar: ${erro.message}` : 'Reinicio solicitado.')
    })
  }
}

registrar(`Watchdog iniciado (porta ${porta}, a cada ${intervaloMs / 1000}s).`)
verificar()
setInterval(verificar, intervaloMs)
