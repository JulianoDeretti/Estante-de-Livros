// Servidor para testar no seu computador:  npm install  →  npm run dev
// Sem variáveis do Redis, os livros ficam salvos no arquivo db.json desta pasta.
const path = require('path');
const express = require('express');
const api = require('./lib/app');
const { motor } = require('./lib/storage');

const PORT = process.env.PORT || 3001;
const servidor = express();

servidor.use(api);
servidor.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
servidor.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

servidor.listen(PORT, () => {
    console.log('════════════════════════════════════════');
    console.log('  💗 BIBLIOTECA DA FOFURA');
    console.log(`  ✅ http://localhost:${PORT}`);
    console.log(`  💾 Armazenamento: ${motor ? motor.tipo : 'não configurado'}`);
    console.log('════════════════════════════════════════');
});
