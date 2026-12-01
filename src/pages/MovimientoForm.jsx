import { useState } from 'react'
import { useApp } from '../store'
import { supabase } from '../lib/supabase'
import { Modal, OpcionesCategoria, Seg } from '../components/ui'
import { fmt2, fmtInput, hoyIso, parseImporte } from '../lib/format'
import DividirMovimiento from './DividirMovimiento'

export default function MovimientoForm({ mov, cuentas, onClose }) {
  const { perfilId, categorias, cmap, movimientos, recargar, setToast } = useApp()
  const [dividir, setDividir] = useState(false)
  const partes = mov?.division_id ? movimientos.filter(m => m.division_id === mov.division_id) : []
  // Sentido del dinero: 'sale' (cargo, importe negativo) o 'entra' (abono, positivo). Es independiente de la categoría.
  const [sentido, setSentido] = useState(mov ? (mov.importe < 0 ? 'sale' : 'entra') : 'sale')
  const [fecha, setFecha] = useState(mov?.fecha || hoyIso())
  const [concepto, setConcepto] = useState(mov?.concepto || '')
  const [importe, setImporte] = useState(mov ? fmtInput(Math.abs(mov.importe)) : '')
  const [cat, setCat] = useState(mov?.categoria_id || '')
  const [cuenta, setCuenta] = useState(mov?.cuenta || '')
  const [tags, setTags] = useState((mov?.etiquetas || []).join(', '))
  const [notas, setNotas] = useState(mov?.notas || '')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)

  const c = cat ? cmap[cat] : null
  const cruzado = c && ((c.tipo === 'gasto' && sentido === 'entra') || (c.tipo === 'ingreso' && sentido === 'sale'))

  const guardar = async e => {
    e.preventDefault()
    const n = parseImporte(importe)
    if (isNaN(n) || n === 0) { setErr('Escribe un importe válido.'); return }
    const valor = sentido === 'sale' ? -Math.abs(n) : Math.abs(n)
    const fila = { perfil_id: perfilId, fecha, concepto: concepto.trim(), importe: Math.round(valor * 100) / 100, categoria_id: cat || null, cuenta: cuenta.trim(), etiquetas: tags.split(',').map(t => t.trim()).filter(Boolean), notas: notas.trim() || null }
    setBusy(true)
    const { error } = mov ? await supabase.from('pf_movimientos').update(fila).eq('id', mov.id) : await supabase.from('pf_movimientos').insert(fila)
    setBusy(false)
    if (error) { setErr(error.message); return }
    setToast(mov ? 'Movimiento guardado' : 'Movimiento añadido')
    await recargar()
    onClose()
  }

  const borrar = async () => {
    if (!confirm('¿Borrar este movimiento?')) return
    const { error } = await supabase.from('pf_movimientos').delete().eq('id', mov.id)
    if (error) { setErr(error.message); return }
    setToast('Movimiento borrado')
    await recargar()
    onClose()
  }

  if (dividir) return <DividirMovimiento mov={mov} onClose={onClose} />
  return (
    <Modal titulo={mov ? 'Editar movimiento' : 'Nuevo movimiento'} onClose={onClose}>
      <form className="col" style={{ gap: 14 }} onSubmit={guardar}>
        {mov?.division_id && (
          <div className="row wrap" style={{ gap: 10, padding: '10px 12px', borderRadius: 12, background: 'var(--accent-soft)' }}>
            <span className="col grow" style={{ gap: 2, minWidth: 180 }}>
              <strong className="small">Parte {mov.division_orden || '?'} de {partes.length} · «{mov.concepto_original || mov.concepto}»</strong>
              <span className="xs muted">Total original {fmt2(mov.importe_original ?? 0)}: {partes.sort((a, b) => (a.division_orden || 0) - (b.division_orden || 0)).map(p => `${fmt2(Math.abs(p.importe))} ${cmap[p.categoria_id]?.nombre || 'sin categoría'}`).join(' + ')}</span>
            </span>
            <button type="button" className="btn sm" onClick={() => setDividir(true)}>Ver reparto</button>
          </div>
        )}
        <Seg full label="Movimiento" valor={sentido} onChange={setSentido} opciones={[['sale', '− Sale dinero'], ['entra', '+ Entra dinero']]} />
        <div className="row" style={{ gap: 10 }}>
          <label className="field grow">Importe (€)<input className="input" inputMode="decimal" autoFocus={!mov} value={importe} onChange={e => setImporte(e.target.value)} placeholder="0,00" required /></label>
          <label className="field grow">Fecha<input className="input" type="date" value={fecha} onChange={e => setFecha(e.target.value)} required /></label>
        </div>
        <label className="field">Concepto<input className="input" value={concepto} onChange={e => setConcepto(e.target.value)} placeholder="Ej.: Mercadona" /></label>
        <label className="field">Categoría<select className="select" value={cat} onChange={e => setCat(e.target.value)}>
          <option value="">Sin categoría</option>
          <OpcionesCategoria categorias={categorias} primero={sentido === 'sale' ? 'gasto' : 'ingreso'} actual={cat} />
        </select></label>
        {cruzado && <span className="xs" style={{ marginTop: -6, padding: '8px 10px', borderRadius: 10, background: 'var(--accent-soft)' }}>{c.tipo === 'gasto' ? `Es un abono en una categoría de gasto: resta lo gastado en «${c.nombre}» (p. ej. los Bizum que te devuelven de una cena).` : `Es un cargo en una categoría de ingreso: resta lo ingresado en «${c.nombre}» (p. ej. una devolución de nómina).`}</span>}
        <div className="row" style={{ gap: 10 }}>
          <label className="field grow">Cuenta<input className="input" list="pf-cuentas" value={cuenta} onChange={e => setCuenta(e.target.value)} placeholder="Ej.: Cuenta principal" /><datalist id="pf-cuentas">{cuentas.map(c => <option key={c} value={c} />)}</datalist></label>
          <label className="field grow">Etiquetas<input className="input" value={tags} onChange={e => setTags(e.target.value)} placeholder="Separadas por comas" /></label>
        </div>
        <label className="field">Notas<textarea className="input" rows={2} value={notas} onChange={e => setNotas(e.target.value)} /></label>
        {err && <div className="error">{err}</div>}
        <div className="row between">
          {mov ? <div className="row" style={{ gap: 8 }}><button type="button" className="btn danger" onClick={borrar}>Borrar</button>{!mov.division_id && <button type="button" className="btn" onClick={() => setDividir(true)} title="Repartir este movimiento en varias partes">÷ Dividir</button>}</div> : <span />}
          <div className="row"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
        </div>
      </form>
    </Modal>
  )
}
