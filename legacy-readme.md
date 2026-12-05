# Masdar - Qatar University Academic Resource Platform

> A centralized platform for Qatar University students to access, share, and request educational resources including lecture notes, past exams, papers, and course materials.

## Why I Built This

As a student at Qatar University, I noticed a recurring problem that affected me and my peers. We were all struggling to find academic materials - lecture notes, past exams, study guides - because everything was scattered across different platforms, WhatsApp groups, and personal collections. There was no central place where we could reliably access or share these resources.

I saw students spending hours searching for materials that someone else already had. I watched as valuable resources got lost because there was no organized system to preserve them. Course materials that could help future students were trapped in individual devices or forgotten group chats.

That's when I decided to build **Masdar** - a platform that would solve these problems for our university community.

## What Masdar Does

I designed Masdar to be a comprehensive solution where:

- **Everything is in one place**: All course materials are centralized and easy to access, so you don't have to hunt through multiple channels to find what you need.

- **Students contribute together**: The platform is community-driven. Anyone can submit resources for existing courses or request new courses to be added, making it a collaborative space.

- **Navigation is simple**: I built an intuitive interface that lets you browse courses by department and quickly find the materials you're looking for.

- **It's secure and scalable**: I implemented JWT authentication for administrative functions and used cloud-based storage to ensure the platform can grow with our needs.

- **Downloads are fast**: By leveraging Cloudflare R2 for storage, I ensured that accessing and downloading content is quick and reliable.

## Technical Architecture

### Tech Stack
- **Backend**: Node.js (Express) behind LiteSpeed on cPanel ("Setup Node.js App"); Node only answers `/api`
- **Database**: PostgreSQL 9.6 (schema in `source/scripts/schema.sql`, safe to re-run)
- **Storage**: files on the account's disk under `/files/<id>/<name>`, served straight by LiteSpeed; uploads arrive in resumable 8 MB pieces
- **Reads without Node**: an hourly job (and every admin change) writes the catalogue as static JSON (`/data/courses.json`, `/data/files.json`, `/data/course/<CODE>.json`), so browsing never touches the database
- **Frontend**: plain ES modules, no build step; English and Arabic (right to left); Paper and Night themes
- **Authentication**: one moderator password, a 30-day httpOnly session cookie

### Key Features

- Search courses and files as you type (course codes with or without the space)
- Browse the archive by college and department; a course page with file-type tabs and a year filter
- Download with one click; mark a file as helpful, share it to WhatsApp, or report a problem
- Save courses on your device and see how many files are new since your last visit
- Share a file (up to 1 GB, several files are zipped, a dropped connection resumes) or request a course, no account needed
- Everything in English and Arabic, on phones, tablets and desktops
- A moderator console at `/admin`: review queue for files, courses and reports, approve or decline with a reason, files and courses tables

## Application Screenshots

### Home Page
<p align="center">
  <img src="images/HomeScreen.png" alt="Masdar Home Page" width="800"/>
</p>

*Browse all available courses and resources organized by department*

### Course Details
<p align="center">
  <img src="images/CourseDetail.png" alt="Course Detail View" width="800"/>
</p>

*View detailed information about courses and download available materials*

### Submit Resources
<p align="center">
  <img src="images/SubmitResource.png" alt="Submit Resource Page" width="800"/>
</p>

*Students can contribute by submitting resources for existing courses*

### Request New Courses
<p align="center">
  <img src="images/SubmitCourse.png" alt="Request Course Page" width="800"/>
</p>

*Request courses that aren't yet available on the platform*

### About Page
<p align="center">
  <img src="images/AboutPage.png" alt="About Page" width="800"/>
</p>

*Learn more about the platform's mission and features*

## 🚀 Getting Started

**Quick start:** with Node 24+ and Docker installed, run `./run-local.sh` from the repo root. It
creates the database container, `source/.env` (printing the moderator password) and the local
folders on the first run, fills an empty database with sample courses and files (`npm run seed`),
then serves http://localhost:3000. The steps below do the same by hand.

### Prerequisites
- Node.js 24 or newer
- PostgreSQL 9.6 or newer (locally: `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=masdar postgres:9.6`)

### Installation

1. **Clone and install**
   ```bash
   git clone https://github.com/acm-qu/masdar.git
   cd masdar/source
   npm install
   ```

2. **Configure** a `source/.env` (never committed):
   ```env
   DATABASE_URL=postgres://postgres:dev@localhost:5432/masdar
   JWT_SECRET=a-long-random-string
   ADMIN_PASSWORD=the-moderator-password
   DATA_DIR=/absolute/path/to/data        # static JSON is written here
   FILES_DIR=/absolute/path/to/files      # finished uploads
   INCOMING_DIR=/absolute/path/to/incoming # uploads in progress
   PORT=3000
   ```

3. **Create the tables and the static data**
   ```bash
   psql "$DATABASE_URL" -f scripts/schema.sql
   node --env-file=.env scripts/cron.js hourly
   ```

4. **Run it and test it**
   ```bash
   npm run dev    # http://localhost:3000 (restarts on changes), console at /admin
   npm test
   ```

## Project Structure

```
source/
├── server.js                 # Express: /api only in production (static files locally)
├── scripts/
│   ├── schema.sql            # PostgreSQL 9.6 schema, idempotent
│   └── cron.js               # hourly: rebuild static JSON · daily: clear abandoned uploads
├── deploy/htaccess           # LiteSpeed rules: SPA fallback, /admin, old-link redirects
├── test/                     # node --test (npm test)
└── public/
    ├── frontend/
    │   ├── index.html        # the student app
    │   ├── admin.html        # the moderator console
    │   ├── css/              # tokens.css (themes), motion.css, app.css, admin.css
    │   └── js/
    │       ├── main.js       # routing, page transitions, shared interactions
    │       ├── router.js  i18n.js  store.js  data.js  html.js  …
    │       ├── views/        # one module per page (home, course, search, archive, …)
    │       └── admin/app.js  # the console
    ├── middleware/           # session check, rate limiting
    ├── routes/               # /api/resources, /api/courses, /api/uploads, /api/admin, /api/auth
    └── services/             # PostgreSQL queries, static data build, disk files
```

The redesign's scope, routes and deploy order are in [`docs/redesign.md`](docs/redesign.md).

## Security

- Every value shown on a page is escaped by default (`js/html.js`), because titles, tags and notes come from anonymous submissions
- Moderator sign-in compares the password in constant time and keeps the session in an httpOnly, SameSite cookie for 30 days
- Submissions, downloads, helpful votes, reports and sign-in attempts are rate-limited per IP
- Uploads accept only document, image and archive types, are stored under random ids, and are paced to the account's disk I/O allowance
- A file only goes live after a moderator approves it, and only once its course is live

## API Endpoints

Public (students):

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/uploads` | POST, PUT `/:id`, POST `/:id/complete` | Resumable upload in 8 MB pieces |
| `/api/resources/submit` | POST | Share a file (goes to review) |
| `/api/courses/request` | POST | Request a course (goes to review) |
| `/api/resources/:id/download` | POST | Count a download |
| `/api/resources/:id/helpful` | POST | Helpful on/off |
| `/api/resources/:id/report` | POST | Report a problem |

Moderators (`/api/admin`, signed in via `/api/auth/login`): `stats`, `queue`, `files`, `course-list`, `reports`, approve and decline (with a reason) for files and courses, edit and delete. Browsing data is static JSON under `/data`, not an API.

## About the Author

My name is **Ahmed Elsheshtawy**, and I'm a student at Qatar University. I built this platform because I experienced firsthand the frustration of not having easy access to academic resources. I wanted to create something that would make student life easier and foster a culture of collaboration and knowledge sharing.

If you have questions, suggestions, or just want to connect, feel free to reach out:

- GitHub: [@Ahmed-Elsheshtawy](https://github.com/Ahmed-Elsheshtawy)
- Project Repository: [QU Academic Content Platform](https://github.com/Ahmed-Elsheshtawy/qu-educational-content)

## License

This project is licensed under the ISC License.

## Contributing

I welcome contributions from anyone who wants to improve this platform! Whether you're a student at QU or just someone who wants to help, here's how you can contribute:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/YourFeature`)
3. Commit your changes (`git commit -m 'Add your feature'`)
4. Push to the branch (`git push origin feature/YourFeature`)
5. Open a Pull Request

I'll review your contribution and work with you to get it merged.

## Acknowledgments

I want to thank my fellow Qatar University students for inspiring this project and providing valuable feedback. I also want to acknowledge the open-source community for creating the incredible tools and libraries that made this platform possible.

---

<p align="center">Built with dedication

<p align="center">Made with ❤️ for Qatar University Students</p>
