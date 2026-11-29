import { sinParametrosSchema, idParamSchema } from '../schemas/request.schema.js';
import { listarTrasladosSchema } from '../schemas/canil.schema.js';
import { Router } from 'express';
import {
  detalle, finalizar, editar, getCaniles,
  asignarCanil,
  solicitarTrasladoExterno,
  gestionarAprobacion,
  confirmarEntrega,
  getTraslados,
  createCanil,
  actualizarSectorCanil,
  deleteCanil
} from '../controllers/canil.controller.js';
import { authenticateToken, requireRole } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  actualizarCanilSchema, finalizarCuarentenaSchema, asignarCanilSchema,
  trasladoExternoSchema,
  gestionAprobacionSchema,
  crearCanilSchema,
  eliminarCanilSchema,
  canilIdParamSchema,
  actualizarSectorCanilSchema
} from '../schemas/canil.schema.js';

const router = Router();
const rolesTrasladoExterno = ['DIRECCION', 'PERSONAL_ADOPCIONES', 'VOLUNTARIO_AVANZADO'];

// Requisito 1: Cualquier miembro del staff autenticado puede ver caniles y asignar/reubicar
router.get('/', authenticateToken, validate(sinParametrosSchema, 'query'), getCaniles);

// Crear un nuevo canil (disponible para staff autenticado)
router.post('/', authenticateToken, validate(crearCanilSchema, 'body'), createCanil);

// Actualizar el sector de un canil existente
router.put(
  '/:id/sector',
  authenticateToken,
  validate(canilIdParamSchema, 'params'),
  validate(actualizarSectorCanilSchema, 'body'),
  actualizarSectorCanil
);

// Eliminar un canil (disponible para staff autenticado)
router.delete('/:id', authenticateToken, validate(eliminarCanilSchema, 'params'), deleteCanil);

router.post('/asignar', authenticateToken, validate(asignarCanilSchema, 'body'), asignarCanil);

// Solicitud de traslado externo (Hogar Temporal o Protectora Aliada)
router.post(
  '/traslados',
  authenticateToken,
  requireRole(...rolesTrasladoExterno),
  validate(trasladoExternoSchema, 'body'),
  solicitarTrasladoExterno
);
router.get('/traslados', authenticateToken, validate(listarTrasladosSchema, 'query'), getTraslados);

// Aprobación de traslado: RESTRICCIÓN ESTRICTA SOLO DIRECCION
router.put('/traslados/:id/aprobacion', authenticateToken, requireRole('DIRECCION'), validate(idParamSchema, 'params'), validate(gestionAprobacionSchema, 'body'), gestionarAprobacion);
router.put('/traslados/:id/entrega', authenticateToken, requireRole(...rolesTrasladoExterno), validate(idParamSchema, 'params'), confirmarEntrega);

router.post('/:id/finalizar-cuarentena', authenticateToken, requireRole('DIRECCION','PERSONAL_VETERINARIO'), validate(idParamSchema, 'params'), validate(finalizarCuarentenaSchema), finalizar);
router.put('/:id', authenticateToken, requireRole('DIRECCION'), validate(idParamSchema, 'params'), validate(actualizarCanilSchema), editar);
router.get('/:id', authenticateToken, validate(idParamSchema, 'params'), detalle);

export default router;
