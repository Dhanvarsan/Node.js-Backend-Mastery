# Node.js Backend Mastery

Interactive **45-day** frontend learning platform for experienced React/Vue/TypeScript developers transitioning into Node.js backend development.

## Stack

- React + TypeScript + Vite
- Tailwind CSS
- React Router
- Lucide React
- LocalStorage progress tracking (no backend required)

## Features

- Full curriculum across 5 modules (Days 1–45)
- Lesson pages with code examples, exercises, common mistakes, and interview Q&A
- Dashboard with completion %, streak, and continue learning
- Module quizzes, bookmarks, notes, search, and dark/light theme

## Modules

1. **Node.js Fundamentals** (Days 1–7)
2. **Express / NestJS** (Days 8–17)
3. **PostgreSQL** (Days 18–25)
4. **Production Concepts** (Days 26–35)
5. **Final Project: HR Management System** (Days 36–45)

## Live site

GitHub Pages: [https://dhanvarsan.github.io/Node.js-Backend-Mastery/](https://dhanvarsan.github.io/Node.js-Backend-Mastery/)

Pushes to `main` deploy automatically via GitHub Actions.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

```bash
npm run build         # type-check + production bundle (local base /)
npm run build:pages   # production bundle for GitHub Pages base path
npm run preview       # serve the built app
```

## Notes

Progress is stored in the browser under the LocalStorage key `node-backend-mastery:learner`. See `ARCHITECTURE.md` for data contracts and folder structure.
