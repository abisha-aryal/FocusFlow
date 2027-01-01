export default function More({ go, onLogout }) {
  return (
    <>
      <h1>More</h1>
      <div className="card">
        <div className="more-links">
          <button aria-label="History" onClick={() => go('History')}>Review</button>
          <button onClick={() => go('Settings')}>Settings</button>
          <button onClick={() => go('Study')}>My Learning</button>
          <button onClick={() => go('Tasks')}>To-Do List</button>
          <button onClick={() => go('Assignments')}>Assignments</button>
          <button onClick={() => go('Activities')}>Activities</button>
          <button onClick={() => go('Learning goals')}>Learning goals</button>
          <button onClick={onLogout}>Log out</button>
        </div>
      </div>
    </>
  )
}
