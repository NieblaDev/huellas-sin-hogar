import { EventEmitter } from 'events';
import prisma from '../config/prisma.js';
import { etiquetaRolHistorico } from '../constants/usuarios.js';

export const notificationEmitter = new EventEmitter();

// Almacén interno en memoria de notificaciones recientes para el personal del refugio
const notificacionesMemoria = [];
const MAX_NOTIFICACIONES = 50;

const limpiarReferenciasInternas = (texto) => String(texto || '')
  .replace(/#\s*\d+/g, '')
  .replace(/\bID\s*(?:Ficha|Solicitud|Registro|Animal|Canil)\s*:?\s*\d+/gi, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

// Listener interno para trazabilidad en consola del servidor
notificationEmitter.on('notificacion:personal', (notificacion) => {
  console.log(
    `[NOTIFICACIÓN REFUGIO] [${notificacion.tipo}] ${notificacion.titulo} — ${notificacion.mensaje}`
  );
});

/**
 * Dispara una notificación dirigida al personal del refugio
 * @param {Object} params
 * @param {string} params.tipo - 'INGRESO_ANIMAL' | 'EXPORTACION_PDF' | 'EXPORTACION_CSV'
 * @param {string} params.titulo - Título breve de la notificación
 * @param {string} params.mensaje - Descripción detallada del evento
 * @param {string[]} [params.destinatarios] - Roles destinatarios
 * @param {Object} [params.usuario] - Usuario que originó el evento
 * @param {Object} [params.metadata] - Datos adicionales asociados al evento
 */
export const notificarPersonalRefugio = async ({
  tipo,
  titulo,
  mensaje,
  destinatarios = ['DIRECCION', 'PERSONAL_VETERINARIO', 'PERSONAL_ADOPCIONES'],
  usuario = null,
  metadata = {}
}) => {
  const nuevaNotificacion = {
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    tipo,
    titulo: limpiarReferenciasInternas(titulo),
    mensaje: limpiarReferenciasInternas(mensaje),
    destinatarios,
    emitidoPor: usuario
      ? {
          id: usuario.id,
          nombre: usuario.nombre,
          email: usuario.email,
          rol: usuario.rol
        }
      : { nombre: 'Sistema', rol: 'SISTEMA' },
    metadata,
    fechaHora: new Date().toISOString()
  };

  notificacionesMemoria.unshift(nuevaNotificacion);
  if (notificacionesMemoria.length > MAX_NOTIFICACIONES) {
    notificacionesMemoria.pop();
  }

  notificationEmitter.emit('notificacion:personal', nuevaNotificacion);

  return nuevaNotificacion;
};

const ROLES_NOTIF_FICHA = ['DIRECCION', 'PERSONAL_VETERINARIO', 'PERSONAL_ADOPCIONES', 'VOLUNTARIO_AVANZADO'];

const puedeVerNotificacion = (notificacion, rolUsuario) => {
  if (!rolUsuario) return true;
  const esConsolidado =
    notificacion?.metadata?.evento === 'EXPORTACION_REPORTE_CONSOLIDADO' ||
    /reporte consolidado/i.test(notificacion?.metadata?.recursoExportado || notificacion?.titulo || '');
  if (esConsolidado) return rolUsuario === 'DIRECCION';

  const esDescargaFicha =
    notificacion?.metadata?.evento === 'EXPORTACION_EXPEDIENTE_ANIMAL' ||
    notificacion?.tipo === 'EXPORTACION_PDF' ||
    notificacion?.tipo === 'EXPORTACION_CSV';
  if (esDescargaFicha) return rolUsuario !== 'VOLUNTARIO_NOVATO';

  return true;
};

/**
 * Obtiene las notificaciones activas filtradas según el rol del usuario:
 * - Reportes consolidados: solo DIRECCION.
 * - Descargas de fichas de animales: todos excepto VOLUNTARIO_NOVATO.
 * - Ingresos de animales: todos los roles habilitados.
 */
export const obtenerNotificacionesPersonal = async (limit = 15, rolUsuario = null) => {
  const condiciones = [{ entidad: 'Animal', accion: 'CREACION' }];

  if (rolUsuario === 'DIRECCION') {
    condiciones.push({ entidad: { startsWith: 'Reporte' } });
  } else if (rolUsuario !== 'VOLUNTARIO_NOVATO') {
    condiciones.push({
      AND: [
        { entidad: { startsWith: 'Reporte' } },
        { NOT: { entidad: { startsWith: 'Reporte Consolidado' } } }
      ]
    });
  }

  try {
    const auditoriasRecientes = await prisma.auditoria.findMany({
      where: { OR: condiciones },
      orderBy: { fechaHora: 'desc' },
      take: limit
    });

    const desdeAuditoria = auditoriasRecientes.map((aud) => {
      const esReporte = aud.entidad.startsWith('Reporte');
      const esConsolidado = aud.entidad.startsWith('Reporte Consolidado');
      const info = aud.valorNuevo || {};

      if (esReporte) {
        return {
          id: `aud-${aud.id}`,
          tipo: info.tipoReporte === 'CSV' ? 'EXPORTACION_CSV' : 'EXPORTACION_PDF',
          titulo: `Exportación de ${info.tipoReporte || 'Reporte'} realizada`,
          mensaje: limpiarReferenciasInternas(`${aud.usuarioNombre || 'Usuario'} (${etiquetaRolHistorico(info.rolUsuario, info.sexoUsuario) || 'Personal'}) exportó: ${info.recursoExportado || aud.entidad}.`),
          destinatarios: esConsolidado ? ['DIRECCION'] : ROLES_NOTIF_FICHA,
          emitidoPor: {
            id: aud.usuarioId,
            nombre: aud.usuarioNombre || 'Sistema',
            email: aud.usuarioEmail
          },
          metadata: info,
          fechaHora: aud.fechaHora.toISOString()
        };
      }

      return {
        id: `aud-${aud.id}`,
        tipo: 'INGRESO_ANIMAL',
        titulo: `Nuevo ingreso registrado: ${info.nombre || 'Animal sin nombre registrado'}`,
        mensaje: `${aud.usuarioNombre || 'Voluntario/Personal'} registró el ingreso de ${info.nombre || 'un animal'} (${info.especie || 'Especie'}, ${info.sexo || 'Sexo'})${info.tipoIngreso ? ` por ${info.tipoIngreso}` : ''}. Ficha del animal disponible.`,
        destinatarios: ['DIRECCION', 'PERSONAL_VETERINARIO', 'PERSONAL_ADOPCIONES'],
        emitidoPor: {
          id: aud.usuarioId,
          nombre: aud.usuarioNombre || 'Sistema',
          email: aud.usuarioEmail
        },
        metadata: {
          animalId: aud.entidadId,
          nombre: info.nombre,
          especie: info.especie,
          sexo: info.sexo,
          estadoSalud: info.estadoSalud,
          tipoIngreso: info.tipoIngreso || 'Rescate'
        },
        fechaHora: aud.fechaHora.toISOString()
      };
    });

    if (desdeAuditoria.length > 0) {
      return desdeAuditoria.slice(0, limit);
    }

    return notificacionesMemoria.filter((n) => puedeVerNotificacion(n, rolUsuario)).slice(0, limit);
  } catch (error) {
    console.error('Error al consultar notificaciones:', error.message);
    return notificacionesMemoria.filter((n) => puedeVerNotificacion(n, rolUsuario)).slice(0, limit);
  }
};
