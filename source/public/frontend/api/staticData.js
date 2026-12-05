// Student-facing reads come from pre-built JSON that LiteSpeed serves as plain files
// (written by services/buildStaticData.js), so browsing never runs server code.
const cache = new Map();

function getJson(url, notFoundMessage) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((response) => {
      if (!response.ok) throw new Error(notFoundMessage);
      return response.json();
    }).catch((error) => {
      cache.delete(url); // allow a retry after a network error
      throw error;
    }));
  }
  return cache.get(url);
}

export const loadCourses = () => getJson('/data/courses.json', 'Failed to fetch courses');

// One file per course holds { course, resources }; "CMPS 151" and "CMPS151" map to CMPS151.json
export const loadCourse = (courseCode) => {
  const code = String(courseCode).replace(/\s+/g, '').toUpperCase();
  return getJson(`/data/course/${encodeURIComponent(code)}.json`, 'Failed to fetch course');
};
