require('dotenv/config');

const http = require('http');
const path = require('path');
const fs = require('fs');
const url = require('url');

const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL
});

const prisma = new PrismaClient({ adapter });

const PORT = process.env.PORT || 3000;
const CUOTA = 120000;
const PUBLIC_DIR = path.join(__dirname, 'public');

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';

    req.on('data', chunk => {
      body += chunk.toString();

      if (body.length > 1e6) {
        req.destroy();
        reject(new Error('Body demasiado grande'));
      }
    });

    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('JSON invalido'));
      }
    });
  });
}

function resumen(personas) {
  const totalPersonas = personas.length;
  const pagadas = personas.filter(p => p.pagado).length;
  const pendientes = totalPersonas - pagadas;

  return {
    cuota: CUOTA,
    totalPersonas,
    pagadas,
    pendientes,
    totalRecaudado: pagadas * CUOTA,
    totalPendiente: pendientes * CUOTA,
    totalEsperado: totalPersonas * CUOTA
  };
}

function cleanPersona(input) {
  return {
    nombre: String(input.nombre || '').trim(),
    telefono: String(input.telefono || '').trim(),
    observaciones: String(input.observaciones || '').trim(),
    pagado: Boolean(input.pagado)
  };
}

async function readPersonas() {
  return await prisma.persona.findMany({
    orderBy: {
      creadoEn: 'desc'
    }
  });
}

async function createPersona(data) {
  return await prisma.persona.create({
    data
  });
}

async function updatePersona(id, data) {
  return await prisma.persona.update({
    where: {
      id: Number(id)
    },
    data
  });
}

async function deletePersona(id) {
  return await prisma.persona.delete({
    where: {
      id: Number(id)
    }
  });
}

function serveStatic(req, res) {
  const parsed = url.parse(req.url);
  let filePath = parsed.pathname === '/' ? '/index.html' : parsed.pathname;

  filePath = path.normalize(filePath).replace(/^\.\.(\\|\/|$)/, '');

  const fullPath = path.join(PUBLIC_DIR, filePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8'
      });
      res.end('Archivo no encontrado');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();

    const types = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8'
    };

    res.writeHead(200, {
      'Content-Type': types[ext] || 'application/octet-stream'
    });

    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    return sendJson(res, 200, { ok: true });
  }

  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;

  try {
    if (pathname === '/api/personas' && req.method === 'GET') {
      const personas = await readPersonas();

      return sendJson(res, 200, {
        personas,
        resumen: resumen(personas)
      });
    }

    if (pathname === '/api/personas' && req.method === 'POST') {
      const body = await readBody(req);
      const persona = cleanPersona(body);

      if (!persona.nombre) {
        return sendJson(res, 400, {
          error: 'El nombre es obligatorio'
        });
      }

      await createPersona(persona);

      const personas = await readPersonas();

      return sendJson(res, 201, {
        personas,
        resumen: resumen(personas)
      });
    }

    const match = pathname.match(/^\/api\/personas\/([^/]+)$/);

    if (match && req.method === 'PUT') {
      const id = decodeURIComponent(match[1]);
      const body = await readBody(req);
      const persona = cleanPersona(body);

      if (!persona.nombre) {
        return sendJson(res, 400, {
          error: 'El nombre es obligatorio'
        });
      }

      await updatePersona(id, persona);

      const personas = await readPersonas();

      return sendJson(res, 200, {
        personas,
        resumen: resumen(personas)
      });
    }

    if (match && req.method === 'DELETE') {
      const id = decodeURIComponent(match[1]);

      await deletePersona(id);

      const personas = await readPersonas();

      return sendJson(res, 200, {
        personas,
        resumen: resumen(personas)
      });
    }

    serveStatic(req, res);
  } catch (error) {
    console.error(error);

    sendJson(res, 500, {
      error: error.message || 'Error interno'
    });
  }
});

server.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});