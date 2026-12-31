import { createTask, updateTask } from '../api/tasks'

export default function TaskForm({ courses, course, edit, run, reset }) {
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (!data.dueDate) data.dueDate = null
    run(async () => {
      if (edit) await updateTask(edit.id, data)
      else await createTask({ ...data, course: course || data.course })
      form.reset()
      reset()
    })
  }
  return <form className="row composer" onSubmit={submit}>
    <input aria-label="Task title" placeholder="What will you study?" name="title"
      defaultValue={edit?.title} required maxLength="120" />
    {!edit && !course && <select aria-label="Task course" name="course" required defaultValue="">
      <option value="" disabled>Choose course</option>
      {courses.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}
    </select>}
    <input aria-label="Due date" type="date" name="dueDate" defaultValue={edit?.dueDate?.slice(0, 10)} />
    <button className="primary">{edit ? 'Save task' : 'Add task'}</button>
    {edit && <button type="button" onClick={reset}>Cancel</button>}
  </form>
}
