import request from './request'

export const listTasks = filters => request('tasks?' + new URLSearchParams(filters))
export const createTask = data => request('tasks', 'POST', data)
export const updateTask = (id, data) => request('tasks/' + id, 'PATCH', data)
export const deleteTask = id => request('tasks/' + id, 'DELETE')
