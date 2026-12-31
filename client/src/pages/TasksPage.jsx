import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getCourse, listCourses } from '../api/courses'
import { listTasks, updateTask, deleteTask } from '../api/tasks'
import Courses from '../components/Courses'
import TaskForm from '../components/TaskForm'

const labels = { todo: 'To do', doing: 'In progress', done: 'Done' }
const options = Object.entries(labels).map(([key, label]) =>
  <option key={key} value={key}>{label}</option>)

export default function TasksPage({ fixedCourse }) {
  const [courses, setCourses] = useState([])
  const [course, setCourse] = useState(fixedCourse || '')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState({ items: [], total: 0, limit: 10 })
  const [edit, setEdit] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let current = true
    async function load() {
      setLoading(true)
      setError('')
      const all = fixedCourse ? [await getCourse(fixedCourse)] : await listCourses()
      const filters = { page }
      if (status) filters.status = status
      if (course) filters.course = course
      const data = await listTasks(filters)
      if (!current) return
      setCourses(all)
      setResult(data)
      if (!data.items.length && page > 1) setPage(page - 1)
    }
    load().catch(e => { if (current) setError(e.message) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [fixedCourse, course, status, page, revision])

  async function run(action) {
    setLoading(true)
    setError('')
    try {
      await action()
      setRevision(n => n + 1)
    } catch (e) {
      setError([e.message, e.details?.[0]?.message].filter(Boolean).join(' · '))
      setLoading(false)
    }
  }

  const last = Math.max(1, Math.ceil(result.total / result.limit))
  return <main>
    <small>{fixedCourse ? courses[0]?.code : 'Study planner'}</small>
    <h1>{fixedCourse ? courses[0]?.name || 'Course' : 'My tasks'}</h1>
    {error && <p role="alert">{error}</p>}
    {loading && <span role="status">Loading…</span>}
    <fieldset disabled={loading}>
      {!fixedCourse && <Courses courses={courses} run={run}
        onRemove={id => { if (course === id) setCourse('') }} />}
      <section>
        {courses.length ? <TaskForm key={edit?.id || course} edit={edit}
          courses={courses} course={course} run={run}
          reset={() => { setEdit(null); setPage(1) }} />
          : !loading && !error && <p>Add a course to create your first task.</p>}
        <div className="row filters">
          <strong>{result.total} {result.total === 1 ? 'task' : 'tasks'}</strong>
          {!fixedCourse && <select aria-label="Filter course" value={course}
            onChange={e => { setCourse(e.target.value); setPage(1); setEdit(null) }}>
            <option value="">All courses</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>}
          <select aria-label="Filter status" value={status}
            onChange={e => { setStatus(e.target.value); setPage(1); setEdit(null) }}>
            <option value="">All statuses</option>{options}
          </select>
        </div>
        {!loading && !error && !result.total && courses.length > 0 && <p>No tasks match this view.</p>}
        {result.items.map(t => <article className="row" key={t.id}>
          <div><Link to={'/courses/' + t.course.id}>{t.course.code}</Link>
            {t.dueDate && <span> · Due {t.dueDate.slice(0, 10)}</span>}
            <h3>{t.title}</h3>
          </div>
          <select aria-label={'Status for ' + t.title} className={t.status} value={t.status}
            onChange={e => run(() => updateTask(t.id, { status: e.target.value }))}>{options}</select>
          <button onClick={() => setEdit(t)}>Edit</button>
          <button className="danger" onClick={() => run(async () => {
            await deleteTask(t.id)
            if (edit?.id === t.id) setEdit(null)
          })}>Delete</button>
        </article>)}
        <footer className="row">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          Page {page} of {last}
          <button disabled={page >= last} onClick={() => setPage(page + 1)}>Next</button>
        </footer>
      </section>
    </fieldset>
  </main>
}
