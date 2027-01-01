import CrudList from '../components/CrudList'
import Icon from '../components/Icon'
import { formatTime, pretty } from '../lib/date'
import { remind, time } from '../lib/fields'

const fields = [
  { name: 'title', label: 'What I am learning', required: true },
  { name: 'description', label: 'What to learn', type: 'textarea' },
  { name: 'target', label: 'Target date (optional)', type: 'date' },
  time,
  remind,
  { name: 'progress', label: 'Progress %', type: 'number', min: 0, max: 100, initial: 0 },
]

export default function Learning({ items, setItems }) {
  return (
    <>
      <h1>Learning goals</h1>
      <CrudList fields={fields} items={items} setItems={setItems} empty="Nothing yet. Try: learn backend."
        render={(g, update) => {
          const done = Number(g.progress) >= 100
          return (
            <label className="check">
              <input type="checkbox" checked={done}
                onChange={() => update(g.id, { progress: done ? 0 : 100 })} />
              <span className="grow">
                <b className={done ? 'done' : ''}>{g.title}</b>
                {g.target && <small className="muted"> by {pretty(g.target)} {formatTime(g.time)}{g.remind === 'Yes' && <Icon name="bell" size={13} />}</small>}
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
