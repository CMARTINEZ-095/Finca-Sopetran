const CUOTA = 120000;
let personas = [];
let filtro = '';

const $ = (id) => document.getElementById(id);

const money = (value) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(value);

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json'
    },
    ...options
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Error en la solicitud');
  }

  return data;
}

function pintarResumen(r) {
  $('resumen').innerHTML = [
    ['Personas', r.totalPersonas],
    ['Pagadas', r.pagadas],
    ['Pendientes', r.pendientes],
    ['Recaudado', money(r.totalRecaudado)],
    ['Pendiente', money(r.totalPendiente)],
    ['Esperado', money(r.totalEsperado)]
  ]
    .map(
      ([label, value]) =>
        `<article class="card"><span>${label}</span><strong>${value}</strong></article>`
    )
    .join('');
}

function pintarTabla() {
  const visibles = personas.filter((p) =>
    `${p.nombre} ${p.telefono} ${p.observaciones}`
      .toLowerCase()
      .includes(filtro)
  );

  $('tabla').innerHTML =
    visibles
      .map(
        (p) => `
    <tr>
      <td><strong>${escapeHtml(p.nombre)}</strong></td>
      <td>${escapeHtml(p.telefono || '-')}</td>
      <td>
        <span class="badge ${p.pagado ? 'pagado' : 'pendiente'}">
          ${p.pagado ? 'Pagado' : 'Pendiente'}
        </span>
      </td>
      <td>${money(CUOTA)}</td>
      <td>${escapeHtml(p.observaciones || '-')}</td>
      <td>
        <div class="rowActions">
          <button class="secondary" onclick="editar('${String(p.id)}')">Editar</button>
          <button class="danger" onclick="eliminar('${String(p.id)}')">Eliminar</button>
        </div>
      </td>
    </tr>
  `
      )
      .join('') || '<tr><td colspan="6">No hay personas registradas.</td></tr>';
}

async function cargar() {
  const data = await api('/api/personas');
  personas = data.personas;
  pintarResumen(data.resumen);
  pintarTabla();
}

function limpiarForm() {
  $('personaId').value = '';
  $('personaForm').reset();
  $('formTitle').textContent = 'Agregar persona';
  $('cancelar').classList.add('hidden');
}

$('personaForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const id = $('personaId').value;

  const payload = {
    nombre: $('nombre').value,
    telefono: $('telefono').value,
    observaciones: $('observaciones').value,
    pagado: $('pagado').checked
  };

  const method = id ? 'PUT' : 'POST';
  const endpoint = id ? `/api/personas/${String(id)}` : '/api/personas';

  const data = await api(endpoint, {
    method,
    body: JSON.stringify(payload)
  });

  personas = data.personas;
  pintarResumen(data.resumen);
  pintarTabla();
  limpiarForm();
});

window.editar = function (id) {
  const p = personas.find((x) => String(x.id) === String(id));

  if (!p) {
    alert('No se encontró la persona para editar');
    return;
  }

  $('personaId').value = String(p.id);
  $('nombre').value = p.nombre;
  $('telefono').value = p.telefono || '';
  $('observaciones').value = p.observaciones || '';
  $('pagado').checked = Boolean(p.pagado);

  $('formTitle').textContent = 'Editar persona';
  $('cancelar').classList.remove('hidden');

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
};

window.eliminar = async function (id) {
  if (!confirm('¿Eliminar esta persona?')) return;

  const data = await api(`/api/personas/${String(id)}`, {
    method: 'DELETE'
  });

  personas = data.personas;
  pintarResumen(data.resumen);
  pintarTabla();
};

$('cancelar').addEventListener('click', limpiarForm);

$('buscar').addEventListener('input', (e) => {
  filtro = e.target.value.toLowerCase();
  pintarTabla();
});

$('exportarCsv').addEventListener('click', () => {
  const rows = [
    ['Nombre', 'Telefono', 'Estado', 'Cuota', 'Observaciones'],
    ...personas.map((p) => [
      p.nombre,
      p.telefono || '',
      p.pagado ? 'Pagado' : 'Pendiente',
      CUOTA,
      p.observaciones || ''
    ])
  ];

  const csv = rows
    .map((row) =>
      row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')
    )
    .join('\n');

  const blob = new Blob([csv], {
    type: 'text/csv;charset=utf-8;'
  });

  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cuotas-finca.csv';
  a.click();

  URL.revokeObjectURL(a.href);
});

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (c) =>
    ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[c])
  );
}

cargar().catch((err) => alert(err.message));