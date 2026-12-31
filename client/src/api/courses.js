import request from './request'

export const listCourses = () => request('courses')
export const getCourse = id => request('courses/' + encodeURIComponent(id))
export const createCourse = data => request('courses', 'POST', data)
export const updateCourse = (id, data) => request('courses/' + id, 'PATCH', data)
export const deleteCourse = id => request('courses/' + id, 'DELETE')
