import { useState } from 'react'
import CrudList from '../components/CrudList'
import { newId } from '../lib/storage'
import { formatTime, pretty, toKey } from '../lib/date'
import { time } from '../lib/fields'

const fields = [
  { name: 'topic', label: 'Topic', required: true },
  { name: 'plan', label: 'What I will study', type: 'textarea' },
  { name: 'date', label: 'Study date', type: 'date', todayButton: true },
  { ...time, label: 'Start time' },
  { name: 'end', label: 'End time', type: 'time' },
  { name: 'status', label: 'Status', options: ['Pending', 'Ongoing', 'Completed'], initial: 'Pending' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
]

const titleOf = (item) => item.title || item.topic || 'Untitled item'
const nodeForm = (item = {}) => ({
  title: item.title || item.topic || '',
  date: item.date || '',
  time: item.time || '',
  end: item.end || '',
})

function StudyNode({ item, items, onAdd, onUpdate, onToggle, onDelete }) {
  const [expanded, setExpanded] = useState(true)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(() => nodeForm())
  const kind = item.kind || 'topic'
  const childKind = kind === 'chapter' ? 'topic' : kind === 'topic' ? 'subtopic' : 'checklist item'
  const children = items.filter((child) => child.parentId === item.id)
  const completeLabel = `Complete ${titleOf(item)}`

  const openAdd = () => {
    setDraft(nodeForm())
    setAdding(true)
    setEditing(false)
  }
  const openEdit = () => {
    setDraft(nodeForm(item))
    setEditing(true)
    setAdding(false)
  }
  const save = (event) => {
    event.preventDefault()
    const title = draft.title.trim()
    if (!title) return
    if (editing) onUpdate(item.id, { ...draft, title })
    else onAdd(item.id, childKind, { ...draft, title })
    setAdding(false)
    setEditing(false)
    setExpanded(true)
  }
  const cancel = () => {
    setAdding(false)
    setEditing(false)
  }
  const setToday = () => {
    const date = toKey()
    if (editing) setDraft((current) => ({ ...current, date }))
    else onUpdate(item.id, { date })
  }
  const form = (label) => (
    <form className="study-node-form" onSubmit={save}>
      <label>
        {label}
        <input aria-label={label} value={draft.title}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} autoFocus />
      </label>
      <div className="field-with-action">
        <label>Study date<input aria-label="Study date" type="date" value={draft.date}
          onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))} /></label>
        <button type="button" className="field-today"
          onClick={() => setDraft((current) => ({ ...current, date: toKey() }))}>Today</button>
      </div>
      <label>
        Start time
        <input aria-label="Start time" type="time" value={draft.time}
          onChange={(event) => setDraft((current) => ({ ...current, time: event.target.value }))} />
      </label>
      <label>
        End time
        <input aria-label="End time" type="time" value={draft.end}
          onChange={(event) => setDraft((current) => ({ ...current, end: event.target.value }))} />
      </label>
      <div className="study-node-form-actions">
        <button type="submit">{editing ? 'Save' : `Add ${childKind}`}</button>
        <button type="button" onClick={cancel}>Cancel</button>
      </div>
    </form>
  )

  return (
    <li className="study-tree-node">
      <div className="study-tree-row">
        <button type="button" className="study-tree-toggle" aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${titleOf(item)}`}
          onClick={() => setExpanded((value) => !value)}>
          {expanded ? '−' : '+'}
        </button>
        <label className="study-tree-check">
          <input type="checkbox" checked={Boolean(item.done)} aria-label={completeLabel}
            onChange={() => onToggle(item.id)} />
        </label>
        <span className={item.done ? 'study-tree-title done' : 'study-tree-title'}>
          {titleOf(item)}
          {(item.date || item.time || item.end) && (
            <small className="study-tree-schedule">
              {item.date && pretty(item.date)}{item.date && item.time ? ' · ' : ''}
              {item.time && formatTime(item.time)}{item.time && item.end ? '–' : ''}
              {item.end && formatTime(item.end)}
            </small>
          )}
        </span>
        {!editing && !adding && (
          <div className="study-tree-actions">
            <button type="button" onClick={setToday}>Today</button>
            <button type="button" onClick={openAdd}>Add {childKind}</button>
            <button type="button" aria-label={`Edit ${titleOf(item)}`} onClick={openEdit}>Edit</button>
            <button type="button" aria-label={`Delete ${titleOf(item)}`} onClick={() => onDelete(item.id)}>Delete</button>
          </div>
        )}
      </div>
      {adding && form(`${childKind} title`)}
      {editing && form(kind === 'chapter' ? 'Chapter title' : kind === 'topic' ? 'Topic title' : `${kind} title`)}
      {expanded && children.length > 0 && (
        <ul className="study-tree-children">
          {children.map((child) => (
            <StudyNode key={child.id} item={child} items={items} onAdd={onAdd} onUpdate={onUpdate}
              onToggle={onToggle} onDelete={onDelete} />
          ))}
        </ul>
      )}
    </li>
  )
}

export default function Study({ subjects, setSubjects, topics, setTopics }) {
  const [name, setName] = useState('')
  const [selected, setSelected] = useState('')
  const [chapterDraft, setChapterDraft] = useState(() => nodeForm())
  const [addingChapter, setAddingChapter] = useState(false)
  const current = subjects.find((subject) => subject.id === selected) || subjects[0]
  const mine = current ? topics.filter((topic) => topic.subjectId === current.id) : []
  const legacyTopics = mine.filter((topic) => !topic.kind)
  const hierarchy = mine.filter((topic) => topic.kind)
  const done = legacyTopics.filter((topic) => topic.status === 'Completed').length +
    hierarchy.filter((item) => item.done).length

  const addSubject = (event) => {
    event.preventDefault()
    if (!name.trim()) return
    const subject = { id: newId(), name: name.trim() }
    setSubjects((all) => [...all, subject])
    setSelected(subject.id)
    setName('')
  }

  const removeSubject = () => {
    if (!confirm(`Delete ${current.name} and its topics?`)) return
    setSubjects((all) => all.filter((subject) => subject.id !== current.id))
    setTopics((all) => all.filter((topic) => topic.subjectId !== current.id))
  }

  const addNode = (parentId, kind, values) => {
    setTopics((all) => [...all, {
      id: newId(), subjectId: current.id, parentId, kind, ...values, done: false,
    }])
  }
  const addChapter = (event) => {
    event.preventDefault()
    const title = chapterDraft.title.trim()
    if (!title) return
    addNode(null, 'chapter', { ...chapterDraft, title })
    setChapterDraft(nodeForm())
    setAddingChapter(false)
  }
  const updateNode = (id, changes) => {
    setTopics((all) => all.map((item) => item.id === id ? { ...item, ...changes } : item))
  }
  const toggleNode = (id) => {
    setTopics((all) => all.map((item) => item.id === id ? { ...item, done: !item.done } : item))
  }
  const deleteNode = (id) => {
    if (!confirm('Delete this item and everything nested under it?')) return
    setTopics((all) => {
      const removed = new Set([id])
      let grew = true
      while (grew) {
        grew = false
        for (const item of all) {
          if (removed.has(item.parentId) && !removed.has(item.id)) {
            removed.add(item.id)
            grew = true
          }
        }
      }
      return all.filter((item) => !removed.has(item.id))
    })
  }

  return (
    <>
      <h1>My Learning</h1>
      <form className="row" onSubmit={addSubject}>
        <input aria-label="New subject" placeholder="New subject, e.g. Physics" value={name}
          onChange={(event) => setName(event.target.value)} />
        <button className="primary">Add subject</button>
      </form>
      <div className="row">
        {subjects.map((subject) => (
          <button key={subject.id} className={subject.id === current?.id ? 'active' : ''}
            onClick={() => setSelected(subject.id)}>{subject.name}</button>
        ))}
      </div>
      {current ? (
        <>
          <div className="row">
            <h2 className="grow">{current.name}: {done}/{mine.length} completed</h2>
            <button onClick={removeSubject}>Delete subject</button>
          </div>
          <progress value={done} max={mine.length || 1} />
          <section className="card study-hierarchy" aria-label="Chapters and nested checklist">
            <h3>Chapters and checklist</h3>
            {!addingChapter ? (
              <button type="button" onClick={() => {
                setChapterDraft(nodeForm())
                setAddingChapter(true)
              }}>Add chapter</button>
            ) : (
              <form className="study-node-form chapter-form" onSubmit={addChapter}>
                <label>
                  Chapter title
                  <input aria-label="Chapter title" value={chapterDraft.title}
                    onChange={(event) => setChapterDraft((currentDraft) => ({
                      ...currentDraft, title: event.target.value,
                    }))} autoFocus />
                </label>
                <div className="field-with-action">
                  <label>Study date<input aria-label="Study date" type="date" value={chapterDraft.date}
                    onChange={(event) => setChapterDraft((currentDraft) => ({
                      ...currentDraft, date: event.target.value,
                    }))} /></label>
                  <button type="button" className="field-today"
                    onClick={() => setChapterDraft((currentDraft) => ({ ...currentDraft, date: toKey() }))}>Today</button>
                </div>
                <label>
                  Start time
                  <input aria-label="Start time" type="time" value={chapterDraft.time}
                    onChange={(event) => setChapterDraft((currentDraft) => ({
                      ...currentDraft, time: event.target.value,
                    }))} />
                </label>
                <label>
                  End time
                  <input aria-label="End time" type="time" value={chapterDraft.end}
                    onChange={(event) => setChapterDraft((currentDraft) => ({
                      ...currentDraft, end: event.target.value,
                    }))} />
                </label>
                <div className="study-node-form-actions">
                  <button type="submit">Add chapter</button>
                  <button type="button" onClick={() => setAddingChapter(false)}>Cancel</button>
                </div>
              </form>
            )}
            {hierarchy.length > 0 && (
              <ul className="study-tree">
                {hierarchy.filter((item) => !item.parentId).map((item) => (
                  <StudyNode key={item.id} item={item} items={hierarchy} onAdd={addNode}
                    onUpdate={updateNode} onToggle={toggleNode} onDelete={deleteNode} />
                ))}
              </ul>
            )}
          </section>
          <CrudList key={current.id} fields={fields} items={topics} setItems={setTopics}
            extra={{ subjectId: current.id }} filter={(topic) => topic.subjectId === current.id && !topic.kind}
            empty="No flat topics yet. Use Add chapter to build a learning hierarchy."
            addLabel="Add topic"
            render={(topic, update) => (
              <label className="check">
                <input type="checkbox" aria-label={`Complete ${titleOf(topic)}`}
                  checked={topic.status === 'Completed'}
                  onChange={() => update(topic.id, {
                    status: topic.status === 'Completed' ? 'Pending' : 'Completed',
                  })} />
                <span>
                  <b className={topic.status === 'Completed' ? 'done' : ''}>{titleOf(topic)}</b>
                  <span className="tag">{topic.status}</span>
                  {topic.date && <small className="muted"> {pretty(topic.date)}</small>}
                  {(topic.time || topic.end) && (
                    <small className="muted"> {formatTime(topic.time)}{topic.time && topic.end ? '–' : ''}{formatTime(topic.end)}</small>
                  )}
                  {topic.plan && <p>{topic.plan}</p>}
                  {topic.notes && <small className="muted">Notes: {topic.notes}</small>}
                </span>
              </label>
            )} />
        </>
      ) : <p className="muted empty">Add a subject to start organizing your learning.</p>}
    </>
  )
}
