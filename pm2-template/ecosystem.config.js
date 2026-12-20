// PM2: mantem o app de pe (autorestart), logs em pm2-template/logs.
// Porta configuravel pela variavel PORT (padrao 3400).
// Mesmo papel do ecosystem.config.cjs do Motos02.
const porta = process.env.PORT || 3400
module.exports = {
  apps: [{
    name: 'template-padrao',
    script: 'npm',
    args: 'run preview',
    cwd: require('path').join(__dirname, '..'),
    env: { PORT: porta, NODE_ENV: 'production' },
    autorestart: true,
    watch: false,
    max_memory_restart: '512M',
    restart_delay: 5000,
    out_file: 'pm2-template/logs/app-out.log',
    error_file: 'pm2-template/logs/app-erro.log',
    merge_logs: true,
    time: true,
  }],
}
