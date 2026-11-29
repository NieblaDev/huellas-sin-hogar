import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import Input from '../components/ui/Input.jsx';
import { AccionesNotificacion, EliminarNotificaciones } from '../components/AccionesNotificacion.jsx';
import useFormulario from '../hooks/useFormulario.js';
import useLecturasNotificaciones from '../hooks/useLecturasNotificaciones.js';
import { reporteSchema } from '../schemas/reporte.schema.js';
import React, { useEffect, useState } from 'react';
import {
  Ban,
  BarChart3,
  Bell,
  Calendar,
  CircleCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Mail,
  RotateCcw
} from 'lucide-react';
import { exportarConsolidado, listarNotificaciones } from '../services/animal.service.js';
import { formatearErrorApi } from '../utils/errores';

const CONFIG_INICIAL = {
  fechaDesde: '',
  fechaHasta: '',
  tipoInformacion: 'TODOS',
  especie: '',
  estadoSalud: '',
  tipoIngreso: '',
  formato: 'CSV'
};

const esReporteConsolidado = (notificacion) =>
  notificacion?.metadata?.evento === 'EXPORTACION_REPORTE_CONSOLIDADO' ||
  /reporte consolidado/i.test(
    notificacion?.metadata?.recursoExportado || notificacion?.titulo || notificacion?.mensaje || ''
  );

export default function ReportesConsolidadosPage({ user }) {
  const reporteForm = useFormulario(reporteSchema, CONFIG_INICIAL);
  const configReporte = reporteForm.valores;
  const setConfigReporte = actualizar => reporteForm.reset(actualizar);
  const descargandoConsolidado = reporteForm.isSubmitting;
  const [exito, setExito] = useState('');
  const [error, setError] = useState('');
  const [notificaciones, setNotificaciones] = useState([]);
  const [notificacionesOpen, setNotificacionesOpen] = useState(false);

  const esDireccion = user?.rol === 'DIRECCION';
  const lecturas = useLecturasNotificaciones(notificaciones.map(n => 'animales:' + n.id));
  const visibles = notificaciones.filter(n => !lecturas.descartada('animales:' + n.id));

  const fetchNotificaciones = async () => {
    try {
      const res = await listarNotificaciones(100);
      if (res.ok) {
        const data = await res.json();
        const soloConsolidados = (data.notificaciones || []).filter(esReporteConsolidado).slice(0, 10);
        setNotificaciones(soloConsolidados);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (esDireccion) fetchNotificaciones();
  }, [esDireccion]);

  const handleExportConsolidado = async (configReporte) => {
    setError('');
    setExito('');

    if (!esDireccion) {
      setError('Acceso exclusivo: Solo la Dirección del refugio cuenta con permisos para exportar reportes consolidados.');
      return;
    }

    if (configReporte.fechaDesde && configReporte.fechaHasta && configReporte.fechaDesde > configReporte.fechaHasta) {
      setError('La fecha de inicio no puede ser posterior a la fecha de término.');
      return;
    }

    try {
      const params = new URLSearchParams();
      if (configReporte.fechaDesde) params.append('fechaDesde', configReporte.fechaDesde);
      if (configReporte.fechaHasta) params.append('fechaHasta', configReporte.fechaHasta);
      if (configReporte.tipoInformacion) params.append('tipoInformacion', configReporte.tipoInformacion);
      if (configReporte.especie) params.append('especie', configReporte.especie);
      if (configReporte.estadoSalud) params.append('estadoSalud', configReporte.estadoSalud);
      if (configReporte.tipoIngreso) params.append('tipoIngreso', configReporte.tipoIngreso);
      if (configReporte.formato) params.append('formato', configReporte.formato);

      const res = await exportarConsolidado(params);

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(formatearErrorApi(errData, 'No pudimos generar el reporte. Inténtalo nuevamente en unos minutos.'));
      }

      const notifHeader = res.headers.get('X-Notification-Message');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const fecha = new Date().toISOString().split('T')[0];
      const ext = configReporte.formato === 'PDF' ? 'pdf' : 'csv';
      link.download = `reporte_consolidado_${configReporte.tipoInformacion.toLowerCase()}_${fecha}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      const msgNotif = notifHeader
        ? decodeURIComponent(notifHeader)
        : `Tu reporte consolidado (${configReporte.formato}) se descargó correctamente.`;
      setExito(msgNotif);
      fetchNotificaciones();
      window.dispatchEvent(
        new CustomEvent('refugio:notificacion', {
          detail: {
            titulo: `Reporte consolidado (${configReporte.formato}) descargado`,
            mensaje: msgNotif
          }
        })
      );
    } catch (err) {
      setError(formatearErrorApi(err, 'No pudimos generar el reporte. Inténtalo nuevamente.'));
    }
  };

  if (!esDireccion) {
    return (
      <div className="portal-page-container">
        <div className="portal-header">
          <div>
            <h2 className="portal-header-title">
              <BarChart3 size={26} aria-hidden="true" />
              <span>Reportes Consolidados</span>
            </h2>
            <p className="portal-header-subtitle">
              Exportación general de gestión operativa en formatos PDF y CSV.
            </p>
          </div>
        </div>

        <Card component="section" className="portal-card" style={{ padding: '28px' }}>
          <div className="portal-alert portal-alert-warning" role="alert" style={{ marginBottom: 0 }}>
            <Lock size={18} aria-hidden="true" />
            <span>
              Acceso exclusivo: Solo la Dirección del refugio cuenta con permisos para generar y exportar reportes consolidados.
            </span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="portal-page-container">
      <div className="portal-header">
        <div>
          <h2 className="portal-header-title">
            <BarChart3 size={26} aria-hidden="true" />
            <span>Reportes Consolidados</span>
          </h2>
          <p className="portal-header-subtitle">
            Genera y exporta balances consolidados de ingresos, adopciones, devoluciones, censo y estado de insumos en PDF o CSV.
          </p>
        </div>

        <div className="portal-header-actions">
          {/* Campanita de notificaciones exclusiva de reportes consolidados */}
          <div style={{ position: 'relative' }}>
            <Button
              type="button"
              onClick={() => setNotificacionesOpen((v) => !v)}
              aria-label="Notificaciones de reportes consolidados"
              aria-expanded={notificacionesOpen}
              title="Notificaciones de reportes consolidados"
              style={{
                position: 'relative',
                background: notificacionesOpen ? 'var(--portal-primary-soft)' : '#fff',
                border: `var(--portal-border-emphasis) solid ${notificacionesOpen ? 'var(--portal-primary)' : '#e9eaed'}`,
                borderRadius: '8px',
                width: '40px',
                height: '40px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <Bell size={20} aria-hidden="true" />
              {lecturas.pendientes > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-6px',
                    right: '-6px',
                    minWidth: '18px',
                    height: '18px',
                    padding: '0 4px',
                    borderRadius: '9px',
                    background: '#b82d44',
                    color: '#fff',
                    fontSize: '0.68rem',
                    fontWeight: '800',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxSizing: 'border-box'
                  }}
                >
                  {lecturas.pendientes}
                </span>
              )}
            </Button>

            {notificacionesOpen && (
              <>
                <div
                  onClick={() => setNotificacionesOpen(false)}
                  style={{ position: 'fixed', inset: 0, zIndex: 400 }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: '48px',
                    right: 0,
                    width: 'min(400px, calc(100vw - 48px))',
                    background: 'var(--portal-surface)',
                    border: 'var(--portal-border-emphasis) solid var(--portal-border)',
                    borderRadius: '14px',
                    boxShadow: '0 12px 32px rgba(20,24,32,0.14)',
                    zIndex: 401,
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '14px 16px',
                      borderBottom: 'var(--portal-border-emphasis) solid #f0f1f3'
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: '800',
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: '#1f2430',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <Mail size={15} aria-hidden="true" /> Reportes Consolidados
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--portal-text-muted)', fontWeight: '600' }}>
                      Sin leer: {lecturas.pendientes}
                    </span>
                  </div>

                  <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '10px' }}>
                    {visibles.length === 0 ? (
                      <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--portal-text-muted)', fontSize: '0.84rem' }}>
                        <Bell size={24} aria-hidden="true" style={{ marginBottom: '6px', opacity: 0.5 }} />
                        <div>No hay notificaciones de reportes consolidados.</div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {visibles.map((n) => (
                          <div
                            key={n.id}
                            style={{
                              padding: '10px 12px',
                              background: '#e5e8ff',
                              borderLeft: '4px solid #4550c0',
                              borderRadius: '8px',
                              fontSize: '0.8rem'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                              <strong style={{ color: '#1f2430' }}>{n.titulo}</strong>
                              <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-muted)', whiteSpace: 'nowrap' }}>
                                {new Date(n.fechaHora).toLocaleDateString('es-CL')}
                              </span>
                            </div>
                            <div style={{ color: '#555e6d', marginTop: '3px', fontSize: '0.78rem' }}>{n.mensaje}</div>
                            <AccionesNotificacion
                              titulo={n.titulo}
                              leida={lecturas.leidas.has('animales:' + n.id)}
                              marcar={() => lecturas.marcar('animales:' + n.id)}
                              descartar={() => lecturas.descartar(['animales:' + n.id])}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {visibles.length > 0 && <EliminarNotificaciones onClick={() => lecturas.descartar()} />}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {exito && (
        <div className="portal-alert portal-alert-success" role="status">
          <CircleCheck size={18} aria-hidden="true" />
          <span style={{ flex: 1 }}>{exito}</span>
          <Button
            type="button"
            onClick={() => setExito('')}
            aria-label="Cerrar aviso"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700, minHeight: 'auto' }}
          >
            ✕
          </Button>
        </div>
      )}

      {error && (
        <div className="portal-alert portal-alert-danger" role="alert">
          <Ban size={18} aria-hidden="true" />
          <span style={{ flex: 1 }}>{error}</span>
          <Button
            type="button"
            onClick={() => setError('')}
            aria-label="Cerrar error"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700, minHeight: 'auto' }}
          >
            ✕
          </Button>
        </div>
      )}

      <Card component="section" className="portal-card" style={{ padding: '26px 28px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: '20px',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--portal-text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={19} color="var(--portal-primary)" aria-hidden="true" />
              <span>Configuración del reporte de gestión</span>
            </h3>
            <p style={{ margin: '6px 0 0', fontSize: '0.85rem', color: 'var(--portal-text-muted)' }}>
              Selecciona el rango de fechas, la dimensión operativa, los filtros complementarios y el formato de descarga.
            </p>
          </div>
        </div>

        <form noValidate onSubmit={reporteForm.handleSubmit(handleExportConsolidado)}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '16px',
              marginBottom: '22px'
            }}
          >
            <div>
              <label
                htmlFor="reporte-fecha-desde"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Fecha Desde
              </label>
              <Input {...reporteForm.campo("fechaDesde", "reporte-fecha-desde")}
                
                type="date"
                value={configReporte.fechaDesde}
                onChange={(e) => reporteForm.cambiar('fechaDesde', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', fontSize: '0.86rem', background: 'var(--portal-surface)' }}
              />
            </div>

            <div>
              <label
                htmlFor="reporte-fecha-hasta"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Fecha Hasta
              </label>
              <Input {...reporteForm.campo("fechaHasta", "reporte-fecha-hasta")}
                
                type="date"
                value={configReporte.fechaHasta}
                onChange={(e) => reporteForm.cambiar('fechaHasta', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', fontSize: '0.86rem', background: 'var(--portal-surface)' }}
              />
            </div>

            <div>
              <label
                htmlFor="reporte-tipo-info"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Tipo de Información
              </label>
              <Input as="select" {...reporteForm.campo("tipoInformacion", "reporte-tipo-info")}
                
                value={configReporte.tipoInformacion}
                onChange={(e) => reporteForm.cambiar('tipoInformacion', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', background: 'var(--portal-surface)', fontSize: '0.86rem' }}
              >
                <option value="TODOS">Consolidado Completo (Todos)</option>
                <option value="INGRESOS">Balance de Ingresos</option>
                <option value="ADOPCIONES">Balance de Adopciones</option>
                <option value="DEVOLUCIONES">Balance de Devoluciones</option>
                <option value="CENSO">Censo y Capacidad</option>
                <option value="INSUMOS">Estado de Insumos</option>
              </Input>
            </div>

            <div>
              <label
                htmlFor="reporte-especie"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Filtro Especie
              </label>
              <Input as="select" {...reporteForm.campo("especie", "reporte-especie")}
                
                value={configReporte.especie}
                onChange={(e) => reporteForm.cambiar('especie', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', background: 'var(--portal-surface)', fontSize: '0.86rem' }}
              >
                <option value="">Todas las especies</option>
                <option value="Perro">Perro (Canina)</option>
                <option value="Gato">Gato (Felina)</option>
              </Input>
            </div>

            <div>
              <label
                htmlFor="reporte-estado-salud"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Filtro Estado de Salud
              </label>
              <Input as="select" {...reporteForm.campo("estadoSalud", "reporte-estado-salud")}
                
                value={configReporte.estadoSalud}
                onChange={(e) => reporteForm.cambiar('estadoSalud', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', background: 'var(--portal-surface)', fontSize: '0.86rem' }}
              >
                <option value="">Todos los estados</option>
                <option value="NORMAL">Normal</option>
                <option value="ESPECIAL">Especial</option>
                <option value="CRITICO">Crítico</option>
              </Input>
            </div>

            <div>
              <label
                htmlFor="reporte-causal"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Filtro Causal Ingreso
              </label>
              <Input as="select" {...reporteForm.campo("tipoIngreso", "reporte-causal")}
                
                value={configReporte.tipoIngreso}
                onChange={(e) => reporteForm.cambiar('tipoIngreso', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', background: 'var(--portal-surface)', fontSize: '0.86rem' }}
              >
                <option value="">Todas las causales</option>
                <option value="Rescate">Rescate</option>
                <option value="Abandono">Abandono</option>
                <option value="Decomiso">Decomiso</option>
              </Input>
            </div>

            <div>
              <label
                htmlFor="reporte-formato"
                style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: 'var(--portal-text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}
              >
                Formato de Exportación
              </label>
              <Input as="select" {...reporteForm.campo("formato", "reporte-formato")}
                
                value={configReporte.formato}
                onChange={(e) => reporteForm.cambiar('formato', e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: 'var(--portal-border-emphasis) solid var(--portal-border)', background: 'var(--portal-surface)', fontWeight: '700', fontSize: '0.86rem' }}
              >
                <option value="CSV">Planilla CSV (Datos / Excel)</option>
                <option value="PDF">Documento Oficial PDF</option>
              </Input>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              borderTop: 'var(--portal-border-emphasis) solid var(--portal-border-subtle)',
              paddingTop: '18px'
            }}
          >
            <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {configReporte.formato === 'PDF' ? (
                <FileText size={15} aria-hidden="true" />
              ) : (
                <FileSpreadsheet size={15} aria-hidden="true" />
              )}
              Cada exportación queda registrada automáticamente en la bitácora de auditoría.
            </span>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button
                type="button"
                onClick={() => {
                  setConfigReporte(CONFIG_INICIAL);
                  setError('');
                  setExito('');
                }}
                className="portal-btn portal-btn-secondary"
              >
                <RotateCcw size={15} aria-hidden="true" /> Restablecer Filtros
              </Button>

              <Button cargando={reporteForm.isSubmitting}
                type="submit"
                disabled={descargandoConsolidado}
                className="portal-btn portal-btn-primary"
              >
                {descargandoConsolidado ? (
                  'Generando reporte...'
                ) : (
                  <>
                    <Download size={16} aria-hidden="true" /> Generar y Descargar Reporte ({configReporte.formato})
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
