import { useState } from 'react'
import { newId } from '../lib/storage'

// One reusable add / edit / delete form and list
export default function CrudList({ fields, items, setItems, render, sort, filter, empty, extra = {} }) {
  const blank = () => Object.fromEntries(fields.map((f) => [f.name, f.initial ?? '']))
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)

  const reset = () => {
    setForm(blank())
    setEditing(null)
  }

  const submit = (e) => {
    e.preventDefault()
    if (editing) setItems((all) => all.map((i) => (i.id === editing ? { ...i, ...form } : i)))
    else setItems((all) => [...all, { ...extra, ...form, id: newId() }])
    reset()
  }

  const update = (id, changes) =>
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...changes } : i)))

  let shown = filter ? items.filter(filter) : [...items]
  if (sort) shown.sort(sort)

  return (
    <>
      <form className="card form" onSubmit={submit}>
        {fields.map((f) => {
          const props = {
            value: form[f.name],
            required: f.required,
            'aria-label': f.label,
            onChange: (e) => setForm({ ...form, [f.name]: e.target.value }),
          }
          return (
            <label key={f.name}>
              {f.label}
              {f.options ? (
                <select {...props}>
                  {f.options.map((o) => <option key={o}>{o}</option>)}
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
          {editing && <button type="button" onClick={reset}>Cancel</button>}
        </div>
      </form>

      {shown.length === 0 && <div className="empty-state"><span aria-hidden="true">🌷</span><p>{empty}</p></div>}
      {shown.map((item) => (
        <div className="card item" key={item.id}>
          <div className="grow">{render(item, update)}</div>
          <button
            onClick={() => {
              setEditing(item.id)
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
      ))}
    </>
  )
}
