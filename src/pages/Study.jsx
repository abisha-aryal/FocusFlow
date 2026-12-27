import { useState } from 'react'
import CrudList from '../components/CrudList'
import { newId } from '../lib/storage'
import { pretty } from '../lib/date'

const fields = [
  { name: 'topic', label: 'Topic', required: true },
  { name: 'plan', label: 'What I will study', type: 'textarea' },
  { name: 'date', label: 'Study date', type: 'date' },
  { name: 'status', label: 'Status', options: ['Pending', 'Ongoing', 'Completed'], initial: 'Pending' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
]

export default function Study({ subjects, setSubjects, topics, setTopics }) {
  const [name, setName] = useState('')
  const [selected, setSelected] = useState('')
  const current = subjects.find((s) => s.id === selected) || subjects[0]
  const mine = current ? topics.filter((t) => t.subjectId === current.id) : []
  const done = mine.filter((t) => t.status === 'Completed').length

  const addSubject = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const subject = { id: newId(), name: name.trim() }
    setSubjects([...subjects, subject])
    setSelected(subject.id)
    setName('')
  }

  const removeSubject = () => {
    if (!confirm(`Delete ${current.name} and its topics?`)) return
    setSubjects(subjects.filter((s) => s.id !== current.id))
    setTopics(topics.filter((t) => t.subjectId !== current.id))
  }

  return (
    <>
      <h1>Study Planner</h1>
      <form className="row" onSubmit={addSubject}>
        <input placeholder="New subject, e.g. Calculus" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary">Add subject</button>
      </form>
      <div className="row">
        {subjects.map((s) => (
          <button key={s.id} className={s.id === current?.id ? 'active' : ''} onClick={() => setSelected(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      {current && (
        <>
          <div className="row">
            <h2 className="grow">{current.name}: {done}/{mine.length} completed</h2>
            <button onClick={removeSubject}>Delete subject</button>
          </div>
          <progress value={done} max={mine.length || 1} />
          <CrudList key={current.id} fields={fields} items={topics} setItems={setTopics}
            extra={{ subjectId: current.id }} filter={(t) => t.subjectId === current.id}
            empty="No topics yet."
            render={(t) => (
              <>
                <b>{t.topic}</b> <span className="tag">{t.status}</span>
                {t.date && <small className="muted"> {pretty(t.date)}</small>}
                {t.plan && <p>{t.plan}</p>}
                {t.notes && <small className="muted">Notes: {t.notes}</small>}
              </>
            )} />
        </>
      )}
    </>
  )
}
