import { useState } from 'react'
import { newId } from '../lib/storage'
import { formatTime, pretty, toKey } from '../lib/date'

const titleOf = (item) => item.title || item.topic || 'Untitled item'
const isDone = (item) => item.kind ? Boolean(item.done) : item.status === 'Completed'
const nodeForm = (item = {}) => ({
  title: item.title || item.topic || '',
  notes: item.notes || '',
  date: item.date || '',
  time: item.time || '',
  end: item.end || '',
})

const ordered = (items, parentId) => items
  .map((item, index) => ({ item, index }))
  .filter(({ item }) => parentId === null ? !item.parentId : item.parentId === parentId)
  .sort((a, b) => (a.item.order ?? a.index) - (b.item.order ?? b.index) || a.index - b.index)
  .map(({ item }) => item)

function NodeEditor({ label, draft, setDraft, onSave, onCancel }) {
  return (
    <form className="study-node-form" onSubmit={onSave}>
      <label>
        {label}
        <input aria-label={label} value={draft.title}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} autoFocus />
      </label>
      <label>
        Notes
        <textarea aria-label="Notes" rows="2" value={draft.notes}
          onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} />
      </label>
      <div className="field-with-action">
        <label>
          Study day
          <input aria-label="Study day" type="date" value={draft.date}
            onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))} />
        </label>
        <button type="button" className="field-today"
          onClick={() => setDraft((current) => ({ ...current, date: toKey() }))}>Today</button>
      </div>
      <label>
        Study time
        <input aria-label="Study time" type="time" value={draft.time}
          onChange={(event) => setDraft((current) => ({ ...current, time: event.target.value }))} />
      </label>
      <label>
        End time
        <input aria-label="End time" type="time" value={draft.end}
          onChange={(event) => setDraft((current) => ({ ...current, end: event.target.value }))} />
      </label>
      <div className="study-node-form-actions">
        <button type="submit">Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function StudyNode({ item, items, onAdd, onUpdate, onToggle, onDelete, onMove }) {
  const [expanded, setExpanded] = useState(true)
  const [editor, setEditor] = useState(null)
  const [draft, setDraft] = useState(() => nodeForm())
  const children = ordered(items, item.id)
  const label = item.kind === 'checklist item' ? 'Checklist item' : item.parentId ? 'Subtopic' : 'Topic'
  const completeLabel = `Complete ${titleOf(item)}`

  const openAdd = () => {
    setDraft(nodeForm())
    setEditor('add')
  }
  const openEdit = () => {
    setDraft(nodeForm(item))
    setEditor('edit')
  }
  const save = (event) => {
    event.preventDefault()
    const title = draft.title.trim()
    if (!title) return
    if (editor === 'edit') onUpdate(item.id, { ...draft, title })
    else onAdd(item, { ...draft, title })
    setEditor(null)
    setExpanded(true)
  }

  return (
    <li className="study-tree-node">
      <div className="study-tree-row">
        <button type="button" className="study-tree-toggle" aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${titleOf(item)}`}
          onClick={() => setExpanded((value) => !value)}>
          {expanded ? '−' : '+'}
        </button>
        <label className="study-tree-check">
          <input type="checkbox" checked={isDone(item)} aria-label={completeLabel}
            onChange={() => onToggle(item.id)} />
        </label>
        <span className={isDone(item) ? 'study-tree-title done' : 'study-tree-title'}>
          {titleOf(item)}
          {(item.date || item.time || item.end) && (
            <small className="study-tree-schedule">
              {item.date && pretty(item.date)}{item.date && item.time ? ' · ' : ''}
              {formatTime(item.time)}{item.time && item.end ? '–' : ''}{formatTime(item.end)}
            </small>
          )}
        </span>
        {!editor && (
          <div className="study-tree-actions">
            <button type="button" onClick={openAdd}>Add subtopic</button>
            <button type="button" aria-label={`Edit ${titleOf(item)}`} onClick={openEdit}>Edit</button>
            <button type="button" aria-label={`Move ${titleOf(item)} up`}
              onClick={() => onMove(item, -1)}>↑</button>
            <button type="button" aria-label={`Move ${titleOf(item)} down`}
              onClick={() => onMove(item, 1)}>↓</button>
            <button type="button" aria-label={`Delete ${titleOf(item)}`} onClick={() => onDelete(item.id)}>Delete</button>
          </div>
        )}
      </div>
      {item.notes && <p className="study-node-notes">{item.notes}</p>}
      {item.plan && <p className="study-node-notes">{item.plan}</p>}
      {editor && (
        <NodeEditor label={editor === 'edit' ? `${label} title` : 'Subtopic title'}
          draft={draft} setDraft={setDraft} onSave={save} onCancel={() => setEditor(null)} />
      )}
      {expanded && children.length > 0 && (
        <ul className="study-tree-children">
          {children.map((child) => (
            <StudyNode key={child.id} item={child} items={items} onAdd={onAdd} onUpdate={onUpdate}
              onToggle={onToggle} onDelete={onDelete} onMove={onMove} />
          ))}
        </ul>
      )}
    </li>
  )
}

export default function Study({ subjects, setSubjects, topics, setTopics }) {
  const [subjectDraft, setSubjectDraft] = useState('')
  const [selected, setSelected] = useState('')
  const [editingSubject, setEditingSubject] = useState(false)
  const [addingTopic, setAddingTopic] = useState(false)
  const [topicDraft, setTopicDraft] = useState(() => nodeForm())
  const current = subjects.find((subject) => subject.id === selected) || subjects[0]
  const mine = current ? topics.filter((topic) => topic.subjectId === current.id) : []
  const knownIds = new Set(mine.map((topic) => topic.id))
  const roots = [
    ...ordered(mine, null),
    ...mine.filter((topic) => topic.parentId && !knownIds.has(topic.parentId)),
  ]
  const done = mine.filter(isDone).length

  const addSubject = (event) => {
    event.preventDefault()
    const name = subjectDraft.trim()
    if (!name) return
    const subject = { id: newId(), name }
    setSubjects((all) => [...all, subject])
    setSelected(subject.id)
    setSubjectDraft('')
  }
  const renameSubject = (event) => {
    event.preventDefault()
    const name = subjectDraft.trim()
    if (!name || !current) return
    setSubjects((all) => all.map((subject) => subject.id === current.id ? { ...subject, name } : subject))
    setSubjectDraft('')
    setEditingSubject(false)
  }
  const removeSubject = () => {
    if (!confirm(`Delete ${current.name} and its topics?`)) return
    setSubjects((all) => all.filter((subject) => subject.id !== current.id))
    setTopics((all) => all.filter((topic) => topic.subjectId !== current.id))
    setSelected('')
  }
  const addRootTopic = (event) => {
    event.preventDefault()
    const title = topicDraft.title.trim()
    if (!title || !current) return
    setTopics((all) => [...all, {
      id: newId(), subjectId: current.id, parentId: null, kind: 'chapter',
      ...topicDraft, title, done: false,
      order: ordered(all.filter((topic) => topic.subjectId === current.id), null).length,
    }])
    setTopicDraft(nodeForm())
    setAddingTopic(false)
  }
  const addSubtopic = (parent, values) => {
    const siblings = ordered(mine, parent.id)
    const kind = parent.kind === 'chapter' ? 'topic' : 'subtopic'
    setTopics((all) => [...all, {
      id: newId(), subjectId: current.id, parentId: parent.id, kind,
      ...values, done: false, order: siblings.length,
    }])
  }
  const updateNode = (id, changes) => {
    setTopics((all) => all.map((item) => item.id === id ? { ...item, ...changes } : item))
  }
  const toggleNode = (id) => {
    setTopics((all) => all.map((item) => item.id === id
      ? item.kind ? { ...item, done: !item.done } : {
        ...item, status: isDone(item) ? 'Pending' : 'Completed',
      }
      : item))
  }
  const deleteNode = (id) => {
    if (!confirm('Delete this item and everything nested under it?')) return
    setTopics((all) => {
      const removed = new Set([id])
      let changed = true
      while (changed) {
        changed = false
        for (const topic of all) {
          if (removed.has(topic.parentId) && !removed.has(topic.id)) {
            removed.add(topic.id)
            changed = true
          }
        }
      }
      return all.filter((topic) => !removed.has(topic.id))
    })
  }
  const moveNode = (item, direction) => {
    const siblings = ordered(mine, item.parentId)
    const index = siblings.findIndex((sibling) => sibling.id === item.id)
    const target = index + direction
    if (target < 0 || target >= siblings.length) return
    const reordered = [...siblings]
    ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
    const orderById = new Map(reordered.map((sibling, position) => [sibling.id, position]))
    setTopics((all) => all.map((topic) => orderById.has(topic.id)
      ? { ...topic, order: orderById.get(topic.id) }
      : topic))
  }

  return (
    <>
      <h1>My Learning</h1>
      <form className="row" onSubmit={addSubject}>
        <input aria-label="New subject" placeholder="Add a subject, e.g. Java" value={subjectDraft}
          onChange={(event) => setSubjectDraft(event.target.value)} />
        <button className="primary">Add subject</button>
      </form>
      <div className="row">
        {subjects.map((subject) => (
          <button key={subject.id} className={subject.id === current?.id ? 'active' : ''}
            onClick={() => { setSelected(subject.id); setAddingTopic(false); setEditingSubject(false) }}>
            {subject.name}
          </button>
        ))}
      </div>
      {current ? (
        <>
          <div className="row">
            <h2 className="grow">{current.name} · {done}/{mine.length} complete</h2>
            {!editingSubject && <button onClick={() => {
              setSubjectDraft(current.name)
              setEditingSubject(true)
            }}>Rename subject</button>}
            <button onClick={removeSubject}>Delete subject</button>
          </div>
          {editingSubject && (
            <form className="row" onSubmit={renameSubject}>
              <input aria-label="Subject name" value={subjectDraft}
                onChange={(event) => setSubjectDraft(event.target.value)} />
              <button className="primary">Save subject</button>
              <button type="button" onClick={() => setEditingSubject(false)}>Cancel</button>
            </form>
          )}
          <progress value={done} max={mine.length || 1} />
          <section className="card study-hierarchy" aria-label="Topics and subtopics">
            <h3>{current.name}</h3>
            {!addingTopic ? (
              <button type="button" onClick={() => {
                setTopicDraft(nodeForm())
                setAddingTopic(true)
              }}>Add topic</button>
            ) : (
              <NodeEditor label="Topic title" draft={topicDraft} setDraft={setTopicDraft}
                onSave={addRootTopic} onCancel={() => setAddingTopic(false)} />
            )}
            {roots.length > 0 && (
              <ul className="study-tree">
                {roots.map((topic) => (
                  <StudyNode key={topic.id} item={topic} items={mine} onAdd={addSubtopic}
                    onUpdate={updateNode} onToggle={toggleNode} onDelete={deleteNode} onMove={moveNode} />
                ))}
              </ul>
            )}
            {!roots.length && !addingTopic && (
              <p className="muted empty">No topics yet. Add a topic to start this subject.</p>
            )}
          </section>
        </>
      ) : <p className="muted empty">Add a subject to organize your topics and notes.</p>}
    </>
  )
}
