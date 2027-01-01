import CrudList from '../components/CrudList'

export default function Todos({ items, setItems }) {
  const fields = [{ name: 'title', label: 'To-do', required: true }]
  const order = (a, b) => Number(a.done) - Number(b.done) || a.title.localeCompare(b.title)

  return (
    <>
      <h1>To-Do List</h1>
      <p className="muted">One simple list for anything you want to remember.</p>
      <CrudList fields={fields} items={items} setItems={setItems} addLabel="Add to-do"
        extra={{ done: false }} sort={order}
        empty="Nothing here yet. Add your first to-do."
        render={(item, update) => (
          <label className="check">
            <input type="checkbox" checked={Boolean(item.done)}
              aria-label={`Complete ${item.title}`}
              onChange={() => update(item.id, { done: !item.done })} />
            <span className={item.done ? 'done' : ''}>{item.title}</span>
          </label>
        )} />
    </>
  )
}