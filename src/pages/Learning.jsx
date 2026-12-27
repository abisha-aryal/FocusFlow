import CrudList from '../components/CrudList'
import { pretty } from '../lib/date'

const fields = [
  { name: 'title', label: 'Goal', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'target', label: 'Target date (optional)', type: 'date' },
  { name: 'progress', label: 'Progress %', type: 'number', min: 0, max: 100, initial: 0 },
]

export default function Learning({ items, setItems }) {
  return (
    <>
      <h1>Learning Goals</h1>
      <CrudList fields={fields} items={items} setItems={setItems} empty="No goals yet. Try: backend basics."
        render={(g, update) => {
          const done = Number(g.progress) >= 100
          return (
            <label className="check">
              <input type="checkbox" checked={done}
                onChange={() => update(g.id, { progress: done ? 0 : 100 })} />
              <span className="grow">
                <b className={done ? 'done' : ''}>{g.title}</b>
                {g.target && <small className="muted"> by {pretty(g.target)}</small>}
                <br />
                {g.description && <><small>{g.description}</small><br /></>}
                <progress value={g.progress || 0} max="100" /> <small>{g.progress || 0}%</small>
              </span>
            </label>
          )
        }} />
    </>
  )
}
