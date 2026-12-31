import { Link } from 'react-router-dom'
import { useState } from 'react'
import { createCourse, updateCourse, deleteCourse } from '../api/courses'

export default function Courses({ courses, run, onRemove }) {
  const [edit, setEdit] = useState(null)
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    run(async () => {
      if (edit) await updateCourse(edit.id, data)
      else await createCourse(data)
      setEdit(null)
      form.reset()
    })
  }
  return <aside>
    <h2>Courses</h2>
    {courses.map(c => <div className="course" key={c.id}>
      <Link to={'/courses/' + c.id}><small>{c.code}</small>{c.name}</Link>
      <button onClick={() => setEdit(c)}>Edit</button>
      <button className="danger" onClick={() => run(async () => {
        await deleteCourse(c.id)
        if (edit?.id === c.id) setEdit(null)
        onRemove(c.id)
      })}>Delete</button>
    </div>)}
    <form key={edit?.id || 'new'} onSubmit={submit}>
      <h3>{edit ? 'Edit course' : 'New course'}</h3>
      <input aria-label="Course name" name="name" defaultValue={edit?.name}
        placeholder="Course name" minLength="2" maxLength="80" required />
      <input aria-label="Course code" name="code" defaultValue={edit?.code}
        placeholder="Course code" required />
      <button className="primary">{edit ? 'Save course' : 'Add course'}</button>
      {edit && <button type="button" onClick={() => setEdit(null)}>Cancel</button>}
    </form>
  </aside>
}
