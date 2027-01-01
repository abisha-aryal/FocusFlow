import { useState } from 'react'
import { newId } from '../lib/storage'
import { toKey } from '../lib/date'
import { addToCalendar } from '../lib/ics'
import Icon from './Icon'

// One reusable add / edit / delete form and list
export default function CrudList({
  fields, items, setItems, render, sort, filter, empty, extra = {}, addLabel = 'Add', remindOn, createItem,
}) {
  const blank = () => Object.fromEntries(fields.map((f) => [f.name, f.initial ?? '']))
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(false)

  const reset = () => {
    setForm(blank())
    setEditing(null)
    setOpen(false)
  }

  const submit = (e) => {
    e.preventDefault()
    if (editing) setItems((all) => all.map((item) => {
      if (item.id !== editing) return item
      const scheduleFields = ['date', 'time', 'end', 'workDate', 'workTime', 'workEnd']
      const scheduleChanged = scheduleFields.some((field) =>
        Object.prototype.hasOwnProperty.call(form, field) && (item[field] ?? '') !== (form[field] ?? ''))
      return { ...item, ...form, ...(scheduleChanged ? { autoScheduled: false } : {}) }
    }))
    else {
      const item = { ...extra, ...form }
      setItems((all) => [...all, { ...(createItem ? createItem(item) : item), id: newId() }])
    }
    reset()
  }

  const update = (id, changes) =>
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...changes } : i)))

  let shown = filter ? items.filter(filter) : [...items]
  if (sort) shown.sort(sort)

  return (
    <>
      {!open && (
        <button className="add" onClick={() => { setForm(blank()); setOpen(true) }}>{addLabel}</button>
      )}
      {open && <form className="card form" onSubmit={submit}>
        {fields.map((f) => {
          const props = {
            value: form[f.name],
            required: f.required,
            'aria-label': f.label,
            onChange: (e) => setForm({ ...form, [f.name]: e.target.value }),
          }
          if (f.type === 'date' && f.todayButton) {
            return (
              <div className="field-with-action" key={f.name}>
                <label>{f.label}<input type="date" {...props} /></label>
                <button type="button" className="field-today"
                  onClick={() => setForm((current) => ({ ...current, [f.name]: toKey() }))}>Today</button>
              </div>
            )
          }
          return (
            <label key={f.name}>
              {f.label}
              {f.options ? (
                <select {...props}>
                    {f.options.map((option) => {
                      const value = typeof option === 'string' ? option : option.value
                      const label = typeof option === 'string' ? option : option.label
                      return <option key={value} value={value}>{label}</option>
                    })}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea rows="2" {...props} />
              ) : (
                <input type={f.type || 'text'} min={f.min} max={f.max} {...props} />
              )}
            </label>
          )
        })}
        <div className="row">
          <button className="primary">{editing ? 'Save' : 'Add'}</button>
          <button type="button" onClick={reset}>Cancel</button>
        </div>
      </form>}

      {shown.length === 0 && <p className="muted empty">{empty}</p>}
      {shown.map((item) => (
        <div className="card item" key={item.id}>
          <div className="grow">{render(item, update)}</div>
          <div className="actions">
          {remindOn && item[remindOn] && item.time && (
            <button title="Add to phone calendar" aria-label="Add to phone calendar"
              onClick={() => addToCalendar(item.title, item[remindOn], item.time, item.end)}><Icon name="calendar" size={16} /></button>
          )}
          <button
            onClick={() => {
              setEditing(item.id)
              setOpen(true)
              setForm(Object.fromEntries(fields.map((f) => [f.name, item[f.name] ?? f.initial ?? ''])))
            }}
          >
            Edit
          </button>
          <button
            onClick={() => {
              if (!confirm('Delete this?')) return
              setItems((all) => all.filter((i) => i.id !== item.id))
              if (editing === item.id) reset()
            }}
          >
            Delete
          </button>
          </div>
        </div>
      ))}
    </>
  )
}
