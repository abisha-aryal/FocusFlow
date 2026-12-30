import Settings from './Settings'

export default function More({ go }) {
  return (
    <>
      <Settings />
      <div className="card">
        <h3>More</h3>
        <div className="row">
          <button onClick={() => go('History')}>History</button>
          <button onClick={() => go('Study')}>Study planner</button>
          <button onClick={() => go('Checkout')}>Checkout!!</button>
        </div>
      </div>
    </>
  )
}
